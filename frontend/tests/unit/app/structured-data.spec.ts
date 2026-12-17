import { describe, expect, it } from "vitest";

import {
  createDashboardDatasetProvenance,
  createDashboardIdentityEntities,
  createDashboardPageProvenance,
  getDashboardEntityIds,
} from "../../../app/utils/structuredData";

const canonicalUrl =
  "https://themightychris.github.io/philly-gun-violence-dashboard";
const ids = getDashboardEntityIds(`${canonicalUrl}/`);

describe("dashboard structured-data identity", () => {
  it("builds stable identifiers from the canonical public URL", () => {
    expect(ids).toMatchObject({
      originalAuthor: "https://www.nickhand.dev/#person",
      website: `${canonicalUrl}#website`,
      dashboardDataset: `${canonicalUrl}/data#dataset`,
      statsDataset: `${canonicalUrl}/stats#dataset`,
      shootingSourceDataset:
        "https://opendataphilly.org/datasets/shooting-victims/#dataset",
    });
  });

  it("credits the original author without naming him as this site's maintainer", () => {
    const [person, website] = createDashboardIdentityEntities(ids);

    expect(person).toMatchObject({
      "@type": "Person",
      "@id": ids.originalAuthor,
      name: "Nick Hand",
      url: "https://www.nickhand.dev/",
    });
    expect(website).toMatchObject({
      "@type": "WebSite",
      "@id": ids.website,
      name: "Philadelphia Gun Violence Dashboard (demonstration)",
    });
    for (const key of ["creator", "maintainer", "publisher", "author"]) {
      expect(website).not.toHaveProperty(key);
    }
    expect(website.isBasedOn).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: "https://www.nickhand.dev/philly-gun-violence-map/",
          author: { "@id": ids.originalAuthor },
        }),
      ]),
    );
    expect(createDashboardPageProvenance(ids)).toEqual({
      isPartOf: { "@id": ids.website },
      inLanguage: "en-US",
    });
    expect(createDashboardDatasetProvenance()).toEqual({
      publisher: {
        "@type": "Project",
        name: "Philly Data Commons",
        url: "https://github.com/CodeForPhilly/phl-data-commons",
      },
    });
  });
});
