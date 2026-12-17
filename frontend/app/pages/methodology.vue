<script setup lang="ts">
import {
  createDashboardPageProvenance,
  getDashboardEntityIds,
  ORIGINAL_METHODOLOGY_URL,
  PHL_DATA_COMMONS_URL,
  PPD_SHOOTING_SOURCE_URL,
} from "~/utils/structuredData";
import { BOUNDARY_OVERLAYS } from "~/utils/mapOverlays";

const { canonicalBaseUrl } = useRuntimeConfig().public;
const siteUrl = String(canonicalBaseUrl).replace(/\/$/, "");
const canonicalUrl = `${siteUrl}/methodology`;
const entityIds = getDashboardEntityIds(siteUrl);
const dataBaseUrl = useDataBaseUrl();

// The map areas listed here come from the same check the map uses to offer an
// overlay, run in the browser, so the list follows the published data.
const mapAreas = ref<string[] | null>(null);
const showsNeighborhoods = computed(
  () => mapAreas.value?.includes("Neighborhoods") ?? false,
);
onMounted(async () => {
  try {
    const { loadMappedOverlayIds } = await import("~/utils/mapOverlays");
    const ids = await loadMappedOverlayIds(dataBaseUrl);
    mapAreas.value = BOUNDARY_OVERLAYS.filter(({ id }) => ids.has(id)).map(
      ({ label }) => label,
    );
  } catch {
    mapAreas.value = null;
  }
});
const martUrl = `${PHL_DATA_COMMONS_URL}/blob/develop/dbt/models/marts/philly_gun_violence_dashboard_shootings.sql`;
const title = "Methodology | Philadelphia Gun Violence Dashboard (demonstration)";
const description =
  "How the data in this demonstration build of the Philadelphia Gun Violence Dashboard is prepared, and what it leaves out.";

useSeoMeta({
  title,
  description,
  ogType: "website",
  ogTitle: title,
  ogDescription: description,
  ogUrl: canonicalUrl,
  ogImage: `${siteUrl}/og-image.png`,
  twitterCard: "summary_large_image",
  twitterTitle: title,
  twitterDescription: description,
  twitterImage: `${siteUrl}/og-image.png`,
});

useHead(() => ({
  link: [{ rel: "canonical", href: canonicalUrl }],
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "@id": entityIds.methodologyPage,
        name: "Methodology of the demonstration build",
        url: canonicalUrl,
        description,
        ...createDashboardPageProvenance(entityIds),
        isBasedOn: [PPD_SHOOTING_SOURCE_URL, martUrl],
      }).replace(/</g, "\\u003c"),
    },
  ],
}));
</script>

<template>
  <main id="main-content" class="civic-reference-page" tabindex="-1">
    <header class="grid-container civic-container civic-page-intro">
      <h1>Methodology</h1>
      <p class="usa-intro">
        This demonstration shows data that the
        <a :href="PHL_DATA_COMMONS_URL" rel="external">Philly Data Commons</a>
        pipeline rebuilds from public Philadelphia Police Department records.
        It follows the original dashboard's definitions where it can, but it
        does not run that project's data system. For the official methodology,
        see the
        <a :href="ORIGINAL_METHODOLOGY_URL" rel="external"
          >original dashboard's methodology page</a
        >.
      </p>
    </header>

    <div class="grid-container civic-container civic-content-section">
      <article class="usa-prose civic-prose">
        <section aria-labelledby="source">
          <h2 id="source">Source</h2>
          <p>
            The records come from the Philadelphia Police Department's
            <a :href="PPD_SHOOTING_SOURCE_URL" rel="external"
              >shooting victims dataset</a
            >
            on OpenDataPhilly. Each row is one person shot, not one incident.
            The pipeline publishes them as the table
            <code>philly_gun_violence_dashboard_shootings</code>; its
            <a :href="martUrl" rel="external">SQL</a> is public. The data is
            preliminary, and the police can revise records after they are
            first published.
          </p>
        </section>

        <section class="civic-rule-section" aria-labelledby="preparation">
          <h2 id="preparation">How records are prepared</h2>
          <ul class="usa-list">
            <li>
              Shootings in which a police officer was involved are left out.
            </li>
            <li>
              Records with no date, or dated later than the time of the build,
              are left out.
            </li>
            <li>
              A record with no time is stored at midnight, so a midnight time
              does not always mean the shooting happened at midnight.
            </li>
            <li>
              A victim the source marks as Latino counts as Hispanic, of any
              race. Other victims are Black, White or Asian as the source
              records them, and any other value or none is Other/Unknown.
            </li>
            <li>
              Ages are grouped as younger than 18, 18 to 30, 31 to 45, older
              than 45, or Unknown when no age is recorded.
            </li>
            <li>
              Locations come from the source, which places each shooting at the
              block rather than the exact address. A location outside the city
              limits is dropped. Records without a location stay in the totals
              and downloads but do not appear on the map.
            </li>
            <li>
              Each location is placed in the area that contains it in each of
              these boundary sets: City Council districts (2024), police
              districts, ZIP Codes, elementary school catchments, Pennsylvania
              House and Senate districts (2022), and the 49 neighborhood areas
              the City hosts for the original dashboard. A point on a shared
              boundary is counted in one area only.
            </li>
          </ul>
          <p v-if="mapAreas && mapAreas.length > 0" data-map-areas>
            Areas the map offers now: {{ mapAreas.join(", ") }}.
            <template v-if="showsNeighborhoods">
              The neighborhood areas are coarser than the 158 neighborhoods on
              OpenDataPhilly.
            </template>
          </p>
          <p v-else>
            The map offers an area when the published table fills its column
            and its boundaries are published.
          </p>
        </section>

        <section class="civic-rule-section" aria-labelledby="updates">
          <h2 id="updates">Updates</h2>
          <p>
            The pipeline loads the City's data one year at a time. A nightly
            schedule reloads a year when its number of records in the source
            changes, and reloads the two most recent years about once a week.
            The tables are rebuilt and republished only when a source has
            changed; on other nights the run is skipped.
          </p>
          <p>
            The site is a set of static files. Your browser downloads the
            published tables and runs DuckDB in the browser to filter and count
            them. There is no server.
          </p>
        </section>

        <section class="civic-rule-section" aria-labelledby="not-included">
          <h2 id="not-included">What this demonstration does not have</h2>
          <ul class="usa-list">
            <li>Homicide totals.</li>
            <li>Court-search results.</li>
            <li>Street names and block numbers.</li>
            <li>
              Coordinate backfill: a location that is missing or outside the
              city limits is not filled in from other police records.
            </li>
          </ul>
          <p>
            Map totals are counts, not rates adjusted for population. The
            records describe reported patterns; they do not explain why a
            shooting happened.
          </p>
        </section>
      </article>
    </div>
  </main>
</template>
