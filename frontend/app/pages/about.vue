<script setup lang="ts">
import {
  createDashboardPageProvenance,
  getDashboardEntityIds,
  NICK_HAND_URL,
  ORIGINAL_DASHBOARD_URL,
  ORIGINAL_REPOSITORY_URL,
  PHL_DATA_COMMONS_URL,
} from "~/utils/structuredData";

const { canonicalBaseUrl } = useRuntimeConfig().public;
const siteUrl = String(canonicalBaseUrl).replace(/\/$/, "");

const canonicalUrl = `${siteUrl}/about`;
const entityIds = getDashboardEntityIds(siteUrl);
const title = "About | Philadelphia Gun Violence Dashboard (demonstration)";
const description =
  "What this demonstration build of the Philadelphia Gun Violence Dashboard is, and where to find the official dashboard.";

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

useHead({
  link: [{ rel: "canonical", href: canonicalUrl }],
  script: [
    {
      type: "application/ld+json",
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "AboutPage",
        "@id": entityIds.aboutPage,
        name: "About this demonstration",
        url: canonicalUrl,
        description,
        ...createDashboardPageProvenance(entityIds),
        mainEntity: { "@id": entityIds.website },
        about: { "@id": entityIds.website },
      }).replace(/</g, "\\u003c"),
    },
  ],
});
</script>

<template>
  <main id="main-content" class="civic-reference-page" tabindex="-1">
    <header class="grid-container civic-container civic-page-intro">
      <h1>About this demonstration</h1>
      <p class="usa-intro">
        This site shows that the Philadelphia Gun Violence Dashboard can run as
        static files, reading open data published by
        <a :href="PHL_DATA_COMMONS_URL" rel="external">Philly Data Commons</a>.
      </p>
    </header>

    <div class="grid-container civic-container civic-content-section">
      <article class="usa-prose civic-prose">
        <p>
          It is a fork of the
          <a :href="ORIGINAL_DASHBOARD_URL" rel="external"
            >Philadelphia Gun Violence Dashboard</a
          >
          built by <a :href="NICK_HAND_URL" rel="external">Nick Hand</a> and
          released under the MIT License
          (<a :href="ORIGINAL_REPOSITORY_URL" rel="external">source code</a>).
          It is not his official dashboard, and it is not a City of
          Philadelphia website.
        </p>
        <p>
          The <NuxtLink to="/methodology">methodology</NuxtLink> describes how
          this build's data is prepared and what it leaves out. For questions
          about the data, use the
          <a :href="ORIGINAL_DASHBOARD_URL" rel="external">official dashboard</a>.
        </p>
      </article>
    </div>
  </main>
</template>
