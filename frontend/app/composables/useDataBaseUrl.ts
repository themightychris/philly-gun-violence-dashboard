import { resolveDataBaseUrl } from "~/utils/lake";

/** The base URL the published tables are read from (see utils/lake.ts). */
export function useDataBaseUrl(): string {
  return resolveDataBaseUrl(String(useRuntimeConfig().public.dataBaseUrl));
}
