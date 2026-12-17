<script setup lang="ts">
import { computed } from "vue";

import { DataNotPublishedError } from "~/utils/lake";

const props = defineProps<{ error?: unknown }>();
defineEmits<{ retry: [] }>();

const base = useDataBaseUrl();
const missing = computed(() => {
  const error = props.error as { cause?: unknown } | null | undefined;
  return (
    error instanceof DataNotPublishedError ||
    error?.cause instanceof DataNotPublishedError
  );
});
</script>

<template>
  <div class="civic-legacy-explorer-state" role="status">
    <template v-if="missing">
      <strong>Data not published yet.</strong>
      <p>
        This demonstration reads its tables from
        <code>{{ base }}</code>, and they are not there yet. They appear once
        the Philly Data Commons pipeline publishes them.
      </p>
    </template>
    <strong v-else>The published data could not be read.</strong>
    <button
      class="usa-button usa-button--outline"
      type="button"
      @click="$emit('retry')"
    >
      Try again
    </button>
  </div>
</template>
