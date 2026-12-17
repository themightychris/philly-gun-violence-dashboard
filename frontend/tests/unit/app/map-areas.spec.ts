import { afterEach, describe, expect, it, vi } from "vitest";

import { mappedOverlayIds } from "../../../app/utils/mapOverlays";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mappedOverlayIds", () => {
  it("offers an area only when its column is filled and its boundary file is published", async () => {
    const fetch = vi.fn(async (url: string) => ({
      ok: url.includes("council_districts") || url.includes("zip_codes"),
    }));
    vi.stubGlobal("fetch", fetch);

    const ids = await mappedOverlayIds(
      "https://data.example.test/",
      new Set(["council_district", "police_district"]),
    );

    expect([...ids]).toEqual(["council-districts"]);
  });
});
