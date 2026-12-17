export type StructuredDataNode = Record<string, unknown>;

// This build is a demonstration fork. Its structured data credits Nick Hand as
// the author of the original dashboard it is based on, and does not name him
// as the author, maintainer or publisher of this site or its data.
export const NICK_HAND_URL = "https://www.nickhand.dev/";
export const NICK_HAND_GITHUB_URL = "https://github.com/nickhand";
export const ORIGINAL_DASHBOARD_URL =
  "https://www.nickhand.dev/philly-gun-violence-map/";
export const ORIGINAL_METHODOLOGY_URL = `${ORIGINAL_DASHBOARD_URL}methodology`;
export const ORIGINAL_REPOSITORY_URL =
  "https://github.com/nickhand/philly-gun-violence-dashboard";
export const PHL_DATA_COMMONS_URL =
  "https://github.com/CodeForPhilly/phl-data-commons";
export const PPD_SHOOTING_SOURCE_URL =
  "https://opendataphilly.org/datasets/shooting-victims/";

export const SITE_NAME = "Philadelphia Gun Violence Dashboard (demonstration)";

export interface DashboardEntityIds {
  aboutPage: string;
  dataPage: string;
  dashboardDataset: string;
  methodologyPage: string;
  originalAuthor: string;
  shootingSourceDataset: string;
  siteUrl: string;
  statsDataset: string;
  statsPage: string;
  website: string;
}

export function getDashboardEntityIds(value: string): DashboardEntityIds {
  const siteUrl = value.replace(/\/+$/, "");

  return {
    aboutPage: `${siteUrl}/about#webpage`,
    dataPage: `${siteUrl}/data#webpage`,
    dashboardDataset: `${siteUrl}/data#dataset`,
    methodologyPage: `${siteUrl}/methodology#webpage`,
    originalAuthor: `${NICK_HAND_URL}#person`,
    shootingSourceDataset: `${PPD_SHOOTING_SOURCE_URL}#dataset`,
    siteUrl,
    statsDataset: `${siteUrl}/stats#dataset`,
    statsPage: `${siteUrl}/stats#webpage`,
    website: `${siteUrl}#website`,
  };
}

export function createDashboardIdentityEntities(
  ids: DashboardEntityIds,
): StructuredDataNode[] {
  return [
    {
      "@type": "Person",
      "@id": ids.originalAuthor,
      name: "Nick Hand",
      url: NICK_HAND_URL,
      sameAs: [NICK_HAND_GITHUB_URL],
    },
    {
      "@type": "WebSite",
      "@id": ids.website,
      name: SITE_NAME,
      url: ids.siteUrl,
      description:
        "A demonstration fork of Nick Hand's Philadelphia Gun Violence Dashboard that runs as a static site on data published by Philly Data Commons. It is not the official dashboard.",
      inLanguage: "en-US",
      isAccessibleForFree: true,
      isBasedOn: [
        {
          "@type": "WebSite",
          name: "Philadelphia Gun Violence Dashboard",
          url: ORIGINAL_DASHBOARD_URL,
          author: { "@id": ids.originalAuthor },
        },
        {
          "@type": "SoftwareSourceCode",
          codeRepository: ORIGINAL_REPOSITORY_URL,
          author: { "@id": ids.originalAuthor },
          license: "https://opensource.org/license/mit",
        },
      ],
    },
  ];
}

export function createDashboardPageProvenance(
  ids: DashboardEntityIds,
): StructuredDataNode {
  return {
    isPartOf: { "@id": ids.website },
    inLanguage: "en-US",
  };
}

export function createDashboardDatasetProvenance(): StructuredDataNode {
  return {
    publisher: {
      "@type": "Project",
      name: "Philly Data Commons",
      url: PHL_DATA_COMMONS_URL,
    },
  };
}
