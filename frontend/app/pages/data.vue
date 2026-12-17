<script setup lang="ts">
import { DASHBOARD_TABLES, dataUrl } from "~/utils/lake";

const base = useDataBaseUrl();
const tables = [
  {
    name: "philly_gun_violence_dashboard_shootings",
    path: DASHBOARD_TABLES.shootings,
    description:
      "One row per person shot, with the same fields as the original dashboard's records: date, outcome, sex, race and ethnicity, age group, location, and the City Council district, police district, ZIP Code, neighborhood, elementary school catchment and Pennsylvania House and Senate district that contain the point. The original's street, block and court-search columns are present but empty.",
  },
  {
    name: "philly_gun_violence_dashboard_stats",
    path: DASHBOARD_TABLES.stats,
    description:
      "One row with this year's totals, the same-day comparison with last year, yearly counts and the category counts behind the charts.",
  },
];

const title = "Data | Philadelphia Gun Violence Dashboard (demonstration)";
const description =
  "The published tables this demonstration build of the dashboard reads.";

useSeoMeta({
  title,
  description,
  ogTitle: title,
  ogDescription: description,
  twitterTitle: title,
  twitterDescription: description,
});
</script>

<template>
  <main id="main-content" class="civic-reference-page" tabindex="-1">
    <header class="grid-container civic-container civic-page-intro">
      <h1>Data</h1>
      <p class="usa-intro">
        This build reads two Parquet tables that the
        <a href="https://github.com/CodeForPhilly/phl-data-commons" rel="external"
          >Philly Data Commons</a
        >
        pipeline rebuilds from the City's shooting victims data. Every column
        is described in the table's <code>collection.json</code>.
      </p>
    </header>

    <div class="grid-container civic-container civic-content-section">
      <article class="usa-prose civic-prose">
        <section v-for="table in tables" :key="table.name" class="civic-rule-section">
          <h2>{{ table.name }}</h2>
          <p>{{ table.description }}</p>
          <ul>
            <li>
              <a :href="dataUrl(base, table.path)" download>Parquet file</a>
            </li>
            <li>
              <a :href="dataUrl(base, table.path.replace(/[^/]+$/, 'collection.json'))"
                >Column descriptions (STAC collection)</a
              >
            </li>
          </ul>
        </section>

        <section class="civic-rule-section">
          <h2>What is not here</h2>
          <p>
            Homicide totals and court-search results are not open data, so this
            demonstration does not show them. Street-block hot spots are not
            offered either: the published data does not match records to
            street blocks. The records come from the
            <a href="https://opendataphilly.org/datasets/shooting-victims/" rel="external"
              >Philadelphia Police Department shooting-victim dataset</a
            >
            and leave out officer-involved shootings, as the original
            dashboard does. The data is preliminary.
          </p>
          <p>
            Filtered records can still be downloaded as CSV or GeoJSON from the
            map's download button.
          </p>
        </section>
      </article>
    </div>
  </main>
</template>
