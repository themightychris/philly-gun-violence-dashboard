import { resolveDataBaseUrl } from "~/utils/lake";

// Read a ?data=<url> override from the address the page was opened with,
// before the router or any data request runs (see utils/lake.ts).
export default defineNuxtPlugin({
  name: "data-base-url",
  enforce: "pre",
  setup() {
    resolveDataBaseUrl("");
  },
});
