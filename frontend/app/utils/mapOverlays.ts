import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
} from "geojson";

import type { BoundaryMapLayerId } from "./mapLayers";
import { DASHBOARD_TABLES, dataUrl, readParquetObjects } from "./lake";
import type { ShootingRow } from "./shootingRecords";

export interface BoundaryOverlayConfig {
  column: keyof ShootingRow;
  dataset: string;
  geoid: string;
  id: BoundaryMapLayerId;
  label: string;
  legendUnit: string;
}

export const BOUNDARY_OVERLAYS: BoundaryOverlayConfig[] = [
  {
    id: "police-districts",
    label: "Police Districts",
    dataset: "police_districts",
    column: "police_district",
    geoid: "police_district",
    legendUnit: "police district",
  },
  {
    id: "council-districts",
    label: "Council Districts",
    dataset: "council_districts",
    column: "council_district",
    geoid: "council_district",
    legendUnit: "council district",
  },
  {
    id: "zip-codes",
    label: "ZIP Codes",
    dataset: "zip_codes",
    column: "zip_code",
    geoid: "zip_code",
    legendUnit: "ZIP code",
  },
  {
    id: "neighborhoods",
    label: "Neighborhoods",
    dataset: "neighborhoods",
    column: "neighborhood",
    geoid: "neighborhood",
    legendUnit: "neighborhood",
  },
  {
    id: "pa-house-districts",
    label: "PA House Districts",
    dataset: "pa_house_districts",
    column: "house_district",
    geoid: "house_district",
    legendUnit: "PA House district",
  },
  {
    id: "pa-senate-districts",
    label: "PA Senate Districts",
    dataset: "pa_senate_districts",
    column: "senate_district",
    geoid: "senate_district",
    legendUnit: "PA Senate district",
  },
  {
    id: "school-catchments",
    label: "School Catchments",
    dataset: "school_catchments",
    column: "school_name",
    geoid: "school_name",
    legendUnit: "school catchment",
  },
];

export const CITY_LIMITS_DATASET = "city_limits";

export type CountedFeatureProperties = NonNullable<GeoJsonProperties> & {
  fatal: number;
  nonfatal: number;
  total_shootings: number;
};

export interface CountedFeatureCollection extends FeatureCollection<
  Geometry,
  CountedFeatureProperties
> {
  maxCount: number;
  representedCount: number;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

// Where each overlay's shapes are published in the data lake (GeoParquet), and
// how the area's name is read from that table so it matches the shootings
// table's column. The original read these from its own API as GeoJSON.
const LAKE_BOUNDARIES: Record<
  string,
  { path: string; name: (row: Record<string, unknown>) => string | null }
> = {
  city_limits: { path: "boundaries/city_limits/city_limits.parquet", name: () => null },
  police_districts: {
    path: "boundaries/police_districts/police_districts.parquet",
    name: (row) => integerText(row.dist_numc),
  },
  council_districts: {
    path: "boundaries/council_districts_2024/council_districts_2024.parquet",
    name: (row) => integerText(row.district_num),
  },
  zip_codes: { path: "boundaries/zip_codes/zip_codes.parquet", name: (row) => text(row.code) },
  neighborhoods: {
    path: "boundaries/neighborhoods/neighborhoods.parquet",
    name: (row) => text(row.neighborhood),
  },
  pa_house_districts: {
    path: "boundaries/pa_house_districts_2022/pa_house_districts_2022.parquet",
    name: (row) => integerText(row.district),
  },
  pa_senate_districts: {
    path: "boundaries/pa_senate_districts_2022/pa_senate_districts_2022.parquet",
    name: (row) => integerText(row.district),
  },
  school_catchments: {
    path: "boundaries/school_catchments_elementary/school_catchments_elementary.parquet",
    name: (row) => text(row.es_name),
  },
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function integerText(value: unknown): string | null {
  const number = Number(value);
  return value !== null && value !== "" && Number.isFinite(number)
    ? String(Math.trunc(number))
    : null;
}

/** Whether a boundary set's file is published at the data address. */
export async function boundaryIsPublished(
  dataBaseUrl: string,
  dataset: string,
): Promise<boolean> {
  const source = LAKE_BOUNDARIES[dataset];
  if (!source) return false;
  try {
    const response = await fetch(dataUrl(dataBaseUrl, source.path), { method: "HEAD" });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * The overlays the map offers: those whose column the published shootings
 * table fills (given as column names) and whose boundary file is published.
 * The explorer, the download panel and the methodology page all use this test,
 * so what they say about areas cannot disagree with the data.
 */
export async function mappedOverlayIds(
  dataBaseUrl: string,
  filledColumns: ReadonlySet<string>,
): Promise<Set<BoundaryMapLayerId>> {
  const checks = await Promise.all(
    BOUNDARY_OVERLAYS.map(async (overlay) =>
      filledColumns.has(String(overlay.column)) &&
      (await boundaryIsPublished(dataBaseUrl, overlay.dataset))
        ? overlay.id
        : null,
    ),
  );
  return new Set(checks.filter((id) => id !== null));
}

/**
 * The same test for a page that does not load DuckDB: the area columns are
 * read from the shootings table with hyparquet and checked for any value.
 */
export async function loadMappedOverlayIds(
  dataBaseUrl: string,
): Promise<Set<BoundaryMapLayerId>> {
  const columns = BOUNDARY_OVERLAYS.map((overlay) => String(overlay.column));
  const rows = await readParquetObjects(
    dataUrl(dataBaseUrl, DASHBOARD_TABLES.shootings),
    { columns },
  );
  const filled = new Set(
    columns.filter((column) =>
      rows.some((row) => row[column] !== null && row[column] !== undefined && row[column] !== ""),
    ),
  );
  return mappedOverlayIds(dataBaseUrl, filled);
}

/**
 * One boundary set as GeoJSON, read from its published GeoParquet file. Each
 * feature carries the area's name under the overlay's geoid property.
 */
export async function fetchBoundaryCollection(
  dataBaseUrl: string,
  dataset: string,
  options: { signal?: AbortSignal } = {},
): Promise<FeatureCollection<Geometry>> {
  const source = LAKE_BOUNDARIES[dataset];
  if (!source) throw new Error(`Unknown boundary dataset: ${dataset}.`);
  const geoid =
    BOUNDARY_OVERLAYS.find((overlay) => overlay.dataset === dataset)?.geoid ?? "name";
  const rows = await readParquetObjects(dataUrl(dataBaseUrl, source.path), options);
  return {
    type: "FeatureCollection",
    features: rows.flatMap((row) =>
      row.geometry
        ? [
            {
              type: "Feature" as const,
              geometry: row.geometry as Geometry,
              properties: { [geoid]: source.name(row) },
            },
          ]
        : [],
    ),
  };
}

export function boundaryOverlayConfig(
  id: BoundaryMapLayerId,
): BoundaryOverlayConfig {
  const config = BOUNDARY_OVERLAYS.find((item) => item.id === id);
  if (!config) throw new Error(`Unknown boundary overlay: ${id}.`);
  return config;
}

interface Counts {
  fatal: number;
  nonfatal: number;
  total: number;
}

function countRows(
  rows: ShootingRow[],
  column: keyof ShootingRow,
): Map<string, Counts> {
  const counts = new Map<string, Counts>();
  for (const row of rows) {
    const raw = row[column];
    if (raw === null || raw === undefined || raw === "") continue;
    const key = String(raw);
    const count = counts.get(key) ?? { fatal: 0, nonfatal: 0, total: 0 };
    count.total += 1;
    if (row.fatal) count.fatal += 1;
    else count.nonfatal += 1;
    counts.set(key, count);
  }
  return counts;
}

export function joinBoundaryCounts(
  collection: FeatureCollection<Geometry>,
  rows: ShootingRow[],
  config: BoundaryOverlayConfig,
): CountedFeatureCollection {
  const counts = countRows(rows, config.column);
  const representedKeys = new Set<string>();
  let maxCount = 0;
  const features = collection.features.map((feature) => {
    const properties = feature.properties ?? {};
    const key = String(properties[config.geoid] ?? "");
    const count = counts.get(key) ?? { fatal: 0, nonfatal: 0, total: 0 };
    if (counts.has(key)) representedKeys.add(key);
    maxCount = Math.max(maxCount, count.total);
    return {
      ...feature,
      properties: {
        ...properties,
        fatal: count.fatal,
        nonfatal: count.nonfatal,
        total_shootings: count.total,
      },
    } as Feature<Geometry, CountedFeatureProperties>;
  });
  const representedCount = [...representedKeys].reduce(
    (total, key) => total + (counts.get(key)?.total ?? 0),
    0,
  );
  return { type: "FeatureCollection", features, maxCount, representedCount };
}

export function joinStreetCounts(
  collection: FeatureCollection<Geometry>,
  rows: ShootingRow[],
): CountedFeatureCollection {
  const counts = countRows(rows, "segment_id");
  const representedKeys = new Set<string>();
  let maxCount = 0;
  const features = collection.features.map((feature) => {
    const properties = feature.properties ?? {};
    const key = String(properties.segment_id ?? "");
    const count = counts.get(key) ?? { fatal: 0, nonfatal: 0, total: 0 };
    if (counts.has(key)) representedKeys.add(key);
    maxCount = Math.max(maxCount, count.total);
    return {
      ...feature,
      properties: {
        ...properties,
        fatal: count.fatal,
        nonfatal: count.nonfatal,
        total_shootings: count.total,
      },
    } as Feature<Geometry, CountedFeatureProperties>;
  });
  const representedCount = [...representedKeys].reduce(
    (total, key) => total + (counts.get(key)?.total ?? 0),
    0,
  );
  return { type: "FeatureCollection", features, maxCount, representedCount };
}

export async function fetchStreetHotSpots(
  _dataBaseUrl: string,
  _rows: ShootingRow[],
  _options: { fetcher?: Fetcher; signal?: AbortSignal } = {},
): Promise<CountedFeatureCollection> {
  throw new Error("Street-block hot spots are not available in this static build.");
}
