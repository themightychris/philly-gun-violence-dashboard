import {
  DASHBOARD_TABLES,
  dataUrl,
  readParquetObjects,
  resolveDataBaseUrl,
} from "~/utils/lake";

import type { StatsSnapshot } from "~/types/stats";

export type { CategorySummary, StatsSnapshot, YearStats } from "~/types/stats";

/**
 * The statistics snapshot: the one row of the published
 * philly_gun_violence_dashboard_stats table, which has the same fields and
 * nesting as the original API's /stats.json. It is read in the browser with
 * hyparquet, so the page paints without waiting for DuckDB.
 */
export function useStatsSnapshot() {
  const configured = String(useRuntimeConfig().public.dataBaseUrl);
  return useAsyncData(
    "stats-snapshot",
    async () => {
      // Resolved when the request runs in the browser, not while the page is
      // being set up, so a ?data= override on the first visit applies.
      const base = resolveDataBaseUrl(configured);
      const [row] = await readParquetObjects<StatsSnapshot>(
        dataUrl(base, DASHBOARD_TABLES.stats),
      );
      if (!row) throw new Error("The statistics table is empty.");
      return row;
    },
    { server: false },
  );
}
