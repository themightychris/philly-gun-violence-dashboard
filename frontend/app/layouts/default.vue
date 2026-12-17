<script setup lang="ts">
import {
  createDashboardIdentityEntities,
  getDashboardEntityIds,
} from "~/utils/structuredData";

const { canonicalBaseUrl: configuredCanonicalBaseUrl } =
  useRuntimeConfig().public;
const canonicalBaseUrl = String(configuredCanonicalBaseUrl).replace(
  /\/$/,
  "",
);
const entityIds = getDashboardEntityIds(canonicalBaseUrl);
const identityEntities = createDashboardIdentityEntities(entityIds);

useHead({
  script: identityEntities.map((entity) => ({
    type: "application/ld+json",
    innerHTML: JSON.stringify({
      "@context": "https://schema.org",
      ...entity,
    }).replace(/</g, "\\u003c"),
  })),
});
</script>

<template>
  <div class="civic-app-shell">
    <aside class="civic-demo-banner" aria-label="About this site">
      <p>
        This is a demonstration fork, not the official dashboard. It runs as
        static files on GitHub Pages and reads its data from
        <a href="https://github.com/CodeForPhilly/phl-data-commons">Philly Data Commons</a>.
        The official dashboard is at
        <a href="https://www.nickhand.dev/philly-gun-violence-map/">nickhand.dev</a>.
      </p>
    </aside>
    <CivicSiteHeader />
    <slot />
    <CivicSiteFooter />
  </div>
</template>

<style>
.civic-demo-banner {
  background: #fff3c4;
  border-bottom: 1px solid #e5c95c;
  color: #1b1b1b;
  font-size: 0.9375rem;
  padding: 0.5rem 1rem;
  text-align: center;
}

.civic-demo-banner p {
  margin: 0;
}

.civic-demo-banner a {
  color: #1a4480;
}

.civic-demo-gap-note {
  font-size: 0.9375rem;
  opacity: 0.85;
}
</style>
