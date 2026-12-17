// Where this static build reads its data: Parquet tables published by the
// Philly Data Commons pipeline (https://github.com/CodeForPhilly/phl-data-commons).
// The base URL is the single runtime setting `public.dataBaseUrl`
// (NUXT_PUBLIC_DATA_BASE_URL at build time). For local testing a page also
// accepts `?data=<url>`, which is remembered for the rest of the visit.

const OVERRIDE_KEY = "pgvd-data-base-url";

export const DASHBOARD_TABLES = {
  shootings: "public_safety/philly_gun_violence_dashboard_shootings/philly_gun_violence_dashboard_shootings.parquet",
  stats: "public_safety/philly_gun_violence_dashboard_stats/philly_gun_violence_dashboard_stats.parquet",
} as const;

/** The base URL a table path is resolved against, always ending in "/". */
export function resolveDataBaseUrl(configured: string): string {
  let base = configured;
  if (typeof window !== "undefined") {
    const requested = new URLSearchParams(window.location.search).get("data");
    if (requested) window.sessionStorage.setItem(OVERRIDE_KEY, requested);
    base = window.sessionStorage.getItem(OVERRIDE_KEY) ?? configured;
    base = new URL(base, window.location.href).href;
  }
  return base.endsWith("/") ? base : `${base}/`;
}

export function dataUrl(base: string, path: string): string {
  return new URL(path, base).href;
}

/** A table that this build reads is not at the configured address (yet). */
export class DataNotPublishedError extends Error {
  constructor(
    readonly url: string,
    readonly detail?: unknown,
  ) {
    super(`No data at ${url}`);
    this.name = "DataNotPublishedError";
  }
}

/** Fetch a published file, turning any failure into DataNotPublishedError. */
export async function fetchDataFile(
  url: string,
  init: RequestInit = {},
): Promise<ArrayBuffer> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if ((error as { name?: string } | null)?.name === "AbortError") throw error;
    // A missing bucket or object can come back without CORS headers, which the
    // browser reports as a network error.
    throw new DataNotPublishedError(url, error);
  }
  if (!response.ok) throw new DataNotPublishedError(url);
  return response.arrayBuffer();
}

/** Read a small Parquet file into plain objects with hyparquet (no DuckDB). */
export async function readParquetObjects<T = Record<string, unknown>>(
  url: string,
  options: { columns?: string[]; signal?: AbortSignal } = {},
): Promise<T[]> {
  const [file, { parquetReadObjects }, { compressors }] = await Promise.all([
    fetchDataFile(url, { signal: options.signal }),
    import("hyparquet"),
    import("hyparquet-compressors"),
  ]);
  return (await parquetReadObjects({
    file,
    columns: options.columns,
    compressors,
  })) as T[];
}
