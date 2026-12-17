// Static build of the dashboard for GitHub Pages: `npm run generate` writes
// .output/public, which reads its data at run time from Parquet tables published
// by the Philly Data Commons pipeline. There is no server and no API.
const appBaseUrl = process.env.NUXT_APP_BASE_URL ?? "/philly-gun-violence-dashboard/";
const siteOrigin = (
  process.env.NUXT_PUBLIC_SITE_URL ?? "https://themightychris.github.io"
).replace(/\/$/, "");
const canonicalBaseUrl =
  process.env.NUXT_PUBLIC_CANONICAL_BASE_URL ??
  `${siteOrigin}${appBaseUrl.replace(/\/$/, "")}`;

export default defineNuxtConfig({
  compatibilityDate: "2026-08-14",
  devtools: { enabled: process.env.NUXT_DEVTOOLS === "true" },
  extends: ["./layers/civic-ui"],
  css: ["~/assets/styles/dashboard.scss"],
  ssr: true,
  nitro: {
    preset: "github_pages",
    prerender: {
      routes: ["/", "/stats", "/data", "/methodology", "/about"],
    },
  },
  app: {
    baseURL: appBaseUrl,
    head: {
      htmlAttrs: { lang: "en" },
      meta: [
        { charset: "utf-8" },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        },
        { name: "theme-color", content: "#353d42" },
      ],
    },
  },
  vite: {
    optimizeDeps: { exclude: ["@duckdb/duckdb-wasm"] },
  },
  runtimeConfig: {
    public: {
      // The one data setting: where the pipeline's Parquet tables are served.
      dataBaseUrl:
        process.env.NUXT_PUBLIC_DATA_BASE_URL ??
        "https://storage.googleapis.com/data.phl.io/",
      canonicalBaseUrl,
      // A demonstration fork: never ask search engines to index it.
      indexable: false,
    },
  },
  typescript: {
    strict: true,
    typeCheck: true,
  },
});
