// DuckDB-WASM over the published shootings table. The engine is loaded only
// when the explorer first needs it, from assets bundled with this site (the
// single-threaded "eh" build, which needs no cross-origin isolation headers).
// All filtering and counting of the explorer runs here as SQL.
import type { AsyncDuckDB, AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

import type { CategorySummary } from "../types/stats";
import { DASHBOARD_TABLES, dataUrl, fetchDataFile } from "./lake";
import {
  AGE_RANGE,
  TIME_RANGE,
  type ShootingFilterState,
  type ShootingHistogramBin,
  type ShootingRangeDimension,
} from "./shootingFilters";
import type { ShootingRow } from "./shootingRecords";

interface Engine {
  connection: AsyncDuckDBConnection;
  db: AsyncDuckDB;
}

const engines = new Map<string, Promise<Engine>>();

async function startEngine(base: string): Promise<Engine> {
  const [duckdb, { default: wasmUrl }, { default: workerUrl }] =
    await Promise.all([
      import("@duckdb/duckdb-wasm"),
      import("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url"),
      import("@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url"),
    ]);
  const worker = new Worker(workerUrl);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  const table = fetchDataFile(dataUrl(base, DASHBOARD_TABLES.shootings));
  await db.instantiate(wasmUrl);
  await db.registerFileBuffer(
    "shootings.parquet",
    new Uint8Array(await table),
  );
  const connection = await db.connect();
  await connection.query(
    "create table shootings as select * from read_parquet('shootings.parquet')",
  );
  return { connection, db };
}

/** The engine for a data base URL, started once per page. */
export function shootingsEngine(base: string): Promise<Engine> {
  let engine = engines.get(base);
  if (!engine) {
    engine = startEngine(base);
    engine.catch(() => engines.delete(base));
    engines.set(base, engine);
  }
  return engine;
}

async function query<T>(base: string, sql: string): Promise<T[]> {
  const { connection } = await shootingsEngine(base);
  const result = await connection.query(sql);
  return result.toArray().map((row) => row.toJSON() as T);
}

function literal(value: string | number): string {
  return typeof value === "number"
    ? String(value)
    : `'${value.split("'").join("''")}'`;
}

function list(values: Array<string | number>): string {
  return values.length ? values.map(literal).join(", ") : "null";
}

function yearClause(year: number | null): string {
  return year === null ? "true" : `year = ${Math.trunc(year)}`;
}

/**
 * The filters as a SQL predicate, with the same meaning as the original
 * in-browser filter: rows with no sex, race, weekday or date never pass; a row
 * with no time counts as midnight; a row with no age passes unless unknown ages
 * are excluded. One range dimension can be left out (for its own histogram).
 */
export function filterPredicate(
  year: number | null,
  filters: ShootingFilterState,
  exclude?: ShootingRangeDimension,
): string {
  const clauses = [
    yearClause(year),
    `sex in (${list(filters.sex)})`,
    `race in (${list(filters.race)})`,
    `weekday in (${list(filters.weekday)})`,
  ];
  if (filters.fatalOnly) clauses.push("fatal");
  if (exclude !== "timeInMs") {
    clauses.push(
      `coalesce("timeInMs", 0) between ${filters.timeInMs[0]} and ${filters.timeInMs[1]}`,
    );
  }
  if (exclude !== "dateInMs") {
    clauses.push(
      `"dateInMs" between ${filters.dateInMs[0]} and ${filters.dateInMs[1]}`,
    );
  }
  if (exclude !== "age") {
    const range = `age between ${filters.age[0]} and ${filters.age[1]}`;
    clauses.push(
      filters.excludeUnknownAge ? range : `(${range} or age is null)`,
    );
  }
  return clauses.map((clause) => `(${clause})`).join(" and ");
}

/** Every record of a year (or of all years, for null), newest first. */
export function loadYearRows(
  base: string,
  year: number | null,
): Promise<ShootingRow[]> {
  return query<ShootingRow>(
    base,
    `select * from shootings where ${yearClause(year)} order by unique_id`,
  );
}

/** The records that pass the filters, newest first. */
export function loadFilteredRows(
  base: string,
  year: number | null,
  filters: ShootingFilterState,
): Promise<ShootingRow[]> {
  return query<ShootingRow>(
    base,
    `select * from shootings where ${filterPredicate(year, filters)} order by unique_id`,
  );
}

/**
 * A 30-bin histogram of one range dimension over the records that pass every
 * other filter: the same bins the original computed in JavaScript.
 */
export async function loadHistogram(
  base: string,
  year: number | null,
  filters: ShootingFilterState,
  dimension: ShootingRangeDimension,
  dateDomain: [number, number] | null,
  thresholds = 30,
): Promise<ShootingHistogramBin[]> {
  const domain =
    dimension === "age"
      ? AGE_RANGE
      : dimension === "timeInMs"
        ? TIME_RANGE
        : dateDomain;
  if (!domain) return [];
  const [minimum, maximum] = domain;
  const span = Math.max(maximum - minimum, 1);
  const width = span / thresholds;
  const column = dimension === "age" ? "age" : `"${dimension}"`;
  const counts = await query<{ bin: number; n: number }>(
    base,
    `select cast(least(${thresholds - 1}, floor(((${column} - ${minimum}) / ${span}) * ${thresholds})) as integer) as bin,
            cast(count(*) as integer) as n
       from shootings
      where ${filterPredicate(year, filters, dimension)}
        and ${column} is not null and ${column} between ${minimum} and ${maximum}
      group by 1`,
  );
  const byBin = new Map(counts.map(({ bin, n }) => [bin, n]));
  return Array.from({ length: thresholds }, (_, index) => ({
    length: byBin.get(index) ?? 0,
    x0: minimum + width * index,
    x1: index === thresholds - 1 ? maximum : minimum + width * (index + 1),
  }));
}

/** The category chart counts for the records that pass the filters. */
export async function loadCategorySummary(
  base: string,
  year: number | null,
  filters: ShootingFilterState,
): Promise<CategorySummary> {
  const count = (condition: string) =>
    `cast(count(*) filter (where ${condition}) as integer)`;
  const [row] = await query<Record<string, number>>(
    base,
    `select cast(count(*) as integer) as total,
            ${count("fatal")} as fatal, ${count("not fatal")} as nonfatal,
            ${count("sex = 'M'")} as m, ${count("sex = 'F'")} as f,
            ${count("race = 'W'")} as w, ${count("race = 'B'")} as b,
            ${count("race = 'H'")} as h, ${count("race = 'A'")} as a,
            ${count("race = 'Other/Unknown'")} as other,
            ${count("age_group = 'Younger than 18'")} as under18,
            ${count("age_group = '18 to 30'")} as age18,
            ${count("age_group = '31 to 45'")} as age31,
            ${count("age_group = 'Older than 45'")} as over45,
            ${count("age_group = 'Unknown'")} as unknown
       from shootings where ${filterPredicate(year, filters)}`,
  );
  const r = row ?? {};
  const n = (key: string) => r[key] ?? 0;
  return {
    year,
    total: n("total"),
    outcome: { true: n("fatal"), false: n("nonfatal") },
    court: {},
    gender: { M: n("m"), F: n("f") },
    race: {
      W: n("w"),
      B: n("b"),
      H: n("h"),
      A: n("a"),
      "Other/Unknown": n("other"),
    },
    age: {
      "Younger than 18": n("under18"),
      "18 to 30": n("age18"),
      "31 to 45": n("age31"),
      "Older than 45": n("over45"),
      Unknown: n("unknown"),
    },
  };
}

/** Which of these columns have at least one value in the published table. */
export async function loadFilledColumns(
  base: string,
  columns: string[],
): Promise<Set<string>> {
  if (columns.length === 0) return new Set();
  const [row] = await query<Record<string, number>>(
    base,
    `select ${columns
      .map((column) => `cast(count("${column}") as integer) as "${column}"`)
      .join(", ")} from shootings`,
  );
  return new Set(columns.filter((column) => (row?.[column] ?? 0) > 0));
}
