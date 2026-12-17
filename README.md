# Philadelphia Gun Violence Dashboard: static demonstration fork

**This is a demonstration fork, not the official dashboard.** The official
dashboard is <https://www.nickhand.dev/philly-gun-violence-map/>, built and
maintained by Nick Hand at
[nickhand/philly-gun-violence-dashboard](https://github.com/nickhand/philly-gun-violence-dashboard).

This fork shows that the same dashboard can run as **static files only**, on
GitHub Pages, with no API, no workers and no scrapers:

- The data work (loading the City's shooting victims data, cleaning it, placing
  each record in its council district, police district, ZIP Code, neighborhood,
  school catchment and state House and Senate district, and the statistics
  snapshot) is done by the shared
  [Philly Data Commons](https://github.com/CodeForPhilly/phl-data-commons)
  pipeline, which publishes it as Parquet tables with documented columns.
- The browser reads those tables directly. The statistics page reads one small
  table with [hyparquet](https://github.com/hyparam/hyparquet); the map
  explorer loads [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview)
  (single-threaded build, served from this site) and runs every filter,
  histogram and category count as SQL.

The interface is Nick Hand's Nuxt frontend, kept as it was except where the
data source changed.

## What is different from the original

- Homicide totals and court-search results are not open data and are not in
  the pipeline, so they are not shown.
- The street-block hot-spot layer is not offered: the published data does not
  match records to street blocks.
- The basemap is OpenFreeMap's keyless Positron style; there are no analytics.
- The site is marked noindex.

## Build

```bash
cd frontend
npm ci
npm test
npm run generate            # writes .output/public
```

The one setting is the data address, `NUXT_PUBLIC_DATA_BASE_URL` (default
`https://storage.googleapis.com/data.phl.io/`). A page also accepts
`?data=<url>` to read the tables from somewhere else, such as a local copy.

## License

MIT, as the original: see [LICENSE](LICENSE) (copyright 2026 Nick Hand).
