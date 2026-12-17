# Frontend (static build)

Nick Hand's Nuxt dashboard, built as static files for GitHub Pages. See the
repository README for what this demonstration fork changes.

```bash
npm ci
npm test              # unit tests (Vitest)
npm run type-check    # tests' TypeScript
npm run generate      # static site in .output/public, base path /philly-gun-violence-dashboard/
```

Data comes from Parquet tables published by the Philly Data Commons pipeline:

- `app/utils/lake.ts`: the data address (`NUXT_PUBLIC_DATA_BASE_URL`, or
  `?data=<url>` on a page) and the table paths
- `app/composables/useStatsSnapshot.ts`: the statistics table, read with
  hyparquet so the page paints before DuckDB loads
- `app/utils/shootingsDb.ts`: DuckDB-WASM (single-threaded build, bundled with
  the site) and the explorer's filters, histograms and category counts as SQL
- `app/utils/mapOverlays.ts`: boundary shapes from the published GeoParquet files

Tests that exercised the original API client, court-search results or the
street-block layer are kept but skipped.
