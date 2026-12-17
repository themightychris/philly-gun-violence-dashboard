<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";

import CivicRangeField from "../../layers/civic-ui/app/components/CivicRangeField.vue";
import CivicSelectField from "../../layers/civic-ui/app/components/CivicSelectField.vue";
import DashboardAddressSearch from "./DashboardAddressSearch.vue";
import DashboardCategoryCharts from "./DashboardCategoryCharts.vue";
import DashboardCheckboxFilter from "./DashboardCheckboxFilter.vue";
import DashboardDownloadPanel from "./DashboardDownloadPanel.vue";
import DashboardExplorerLoading from "./DashboardExplorerLoading.vue";
import DashboardFilterPanel from "./DashboardFilterPanel.vue";
import DashboardPointMap from "./DashboardPointMap.client.vue";
import DashboardRangeFilter from "./DashboardRangeFilter.vue";
import type { CategorySummary } from "~/composables/useStatsSnapshot";
import type { AddressResult } from "~/utils/geocoding";
import {
  DEFAULT_MAP_LAYERS,
  formatMapLayersParam,
  getBoundaryMapLayer,
  getToggleableMapLayers,
  type BoundaryMapLayerId,
  type MapLayerId,
  type ToggleableMapLayerId,
} from "~/utils/mapLayers";
import { BOUNDARY_OVERLAYS } from "~/utils/mapOverlays";
import type { MapView } from "~/utils/mapView";
import {
  createShootingFilterState,
  hasActiveShootingFilters,
  RACE_VALUES,
  SEX_VALUES,
  WEEKDAY_VALUES,
  type NumericRange,
  type ShootingCategoryDimension,
  type ShootingFilterState,
  type ShootingHistogramBin,
  type ShootingRangeDimension,
} from "~/utils/shootingFilters";
import { DataNotPublishedError } from "~/utils/lake";
import type { ShootingRow } from "~/utils/shootingRecords";
import {
  loadShootingRecords,
  summarizeShootingRecords,
  type ShootingRecordResult,
} from "~/utils/shootingRecords";
import { track } from "~/utils/analytics";

const props = defineProps<{
  initialCategorySummary?: CategorySummary;
  initialView: MapView;
  layers: MapLayerId[];
  year: number | null;
}>();

const route = useRoute();
const router = useRouter();
const sexItems = [
  { label: "Male", value: SEX_VALUES[0] },
  { label: "Female", value: SEX_VALUES[1] },
];
const raceItems = [
  { label: "White (Non-Hispanic)", value: RACE_VALUES[0] },
  { label: "Black (Non-Hispanic)", value: RACE_VALUES[1] },
  { label: "Hispanic (Black or White)", value: RACE_VALUES[2] },
  { label: "Asian", value: RACE_VALUES[3] },
  { label: "Other/Unknown", value: RACE_VALUES[4] },
];
const weekdayItems = [
  { label: "Sunday", value: WEEKDAY_VALUES[0] },
  { label: "Monday", value: WEEKDAY_VALUES[1] },
  { label: "Tuesday", value: WEEKDAY_VALUES[2] },
  { label: "Wednesday", value: WEEKDAY_VALUES[3] },
  { label: "Thursday", value: WEEKDAY_VALUES[4] },
  { label: "Friday", value: WEEKDAY_VALUES[5] },
  { label: "Saturday", value: WEEKDAY_VALUES[6] },
];
const mapLayerItems = [
  { label: "Point locations", value: "point-locations" },
  { label: "Heat map", value: "heat-map" },
];
// An overlay is offered only when the published shootings table fills its
// column and its boundary file is published, so it appears by itself once the
// pipeline publishes both.
const availableOverlays = shallowRef<Set<string>>(new Set());
// The download panel also offers a CSV summary by an area whose column is
// filled even when its boundary file is not published.
const filledOverlays = shallowRef<Set<string>>(new Set());
const boundaryLayerOptions = computed(() =>
  BOUNDARY_OVERLAYS.filter(({ id }) => availableOverlays.value.has(id)).map(
    ({ id, label }) => ({ label, value: id }),
  ),
);

async function checkOverlays(): Promise<void> {
  try {
    const db = await import("~/utils/shootingsDb");
    const { boundaryIsPublished } = await import("~/utils/mapOverlays");
    const filled = await db.loadFilledColumns(
      dataBaseUrl,
      BOUNDARY_OVERLAYS.map((overlay) => String(overlay.column)),
    );
    filledOverlays.value = new Set(
      BOUNDARY_OVERLAYS.filter(({ column }) => filled.has(String(column))).map(
        ({ id }) => id,
      ),
    );
    const checks = await Promise.all(
      BOUNDARY_OVERLAYS.map(async (overlay) =>
        filled.has(String(overlay.column)) &&
        (await boundaryIsPublished(dataBaseUrl, overlay.dataset))
          ? overlay.id
          : null,
      ),
    );
    availableOverlays.value = new Set(checks.filter((id) => id !== null));
  } catch {
    availableOverlays.value = new Set();
    filledOverlays.value = new Set();
  }
}

const dataBaseUrl = useDataBaseUrl();
const state = ref<"loading" | "ready" | "error">("loading");
const notPublished = ref(false);
const records = shallowRef<ShootingRecordResult | null>(null);
const defaults = shallowRef<ShootingFilterState | null>(null);
const filters = ref<ShootingFilterState | null>(null);
const boundaryOpacity = ref(0.5);
const savedToggleableLayers = ref<ToggleableMapLayerId[]>([
  ...DEFAULT_MAP_LAYERS,
]);
const searchLocation = shallowRef<AddressResult | null>(null);
const searchResetKey = ref(0);
let requestController: AbortController | null = null;
let requestTimer: ReturnType<typeof setTimeout> | null = null;
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let loadId = 0;

const boundaryLayer = computed(() => getBoundaryMapLayer(props.layers));
const selectedToggleableLayers = computed(() => {
  const selected = getToggleableMapLayers(props.layers);
  return boundaryLayer.value ? savedToggleableLayers.value : selected;
});

// Filtering, histograms and category counts run as SQL in DuckDB-WASM
// (utils/shootingsDb.ts) whenever a filter changes.
const filteredRows = shallowRef<ShootingRow[]>([]);
const liveSummary = shallowRef<CategorySummary | undefined>(undefined);
const timeHistogram = shallowRef<ShootingHistogramBin[]>([]);
const dateHistogram = shallowRef<ShootingHistogramBin[]>([]);
const ageHistogram = shallowRef<ShootingHistogramBin[]>([]);
let queryId = 0;
let queryTimer: ReturnType<typeof setTimeout> | null = null;

const filteredRecords = computed(() =>
  summarizeShootingRecords(filteredRows.value),
);
const missingLocationCount = computed(
  () =>
    filteredRecords.value.recordCount -
    filteredRecords.value.points.features.length,
);

const filtersActive = computed(() =>
  filters.value && defaults.value
    ? hasActiveShootingFilters(filters.value, defaults.value)
    : false,
);

function dateDomain(): [number, number] | null {
  const dates = (records.value?.rows ?? []).flatMap((row) =>
    typeof row.dateInMs === "number" && Number.isFinite(row.dateInMs)
      ? [row.dateInMs]
      : [],
  );
  return dates.length > 0 ? [Math.min(...dates), Math.max(...dates)] : null;
}

async function runQueries(): Promise<void> {
  const current = filters.value;
  if (!current || !records.value) return;
  const id = ++queryId;
  const db = await import("~/utils/shootingsDb");
  const domain = dateDomain();
  const year = props.year;
  try {
    const [rows, summary, time, date, age] = await Promise.all([
      db.loadFilteredRows(dataBaseUrl, year, current),
      db.loadCategorySummary(dataBaseUrl, year, current),
      db.loadHistogram(dataBaseUrl, year, current, "timeInMs", domain),
      db.loadHistogram(dataBaseUrl, year, current, "dateInMs", domain),
      db.loadHistogram(dataBaseUrl, year, current, "age", domain),
    ]);
    if (id !== queryId) return;
    filteredRows.value = rows;
    liveSummary.value = summary;
    timeHistogram.value = time;
    dateHistogram.value = date;
    ageHistogram.value = age;
  } catch {
    if (id === queryId) state.value = "error";
  }
}

watch(
  filters,
  () => {
    if (queryTimer) clearTimeout(queryTimer);
    queryTimer = setTimeout(() => {
      queryTimer = null;
      void runQueries();
    }, 60);
  },
  { deep: true },
);

function cloneFilters(value: ShootingFilterState): ShootingFilterState {
  return {
    ...value,
    age: [...value.age],
    dateInMs: [...value.dateInMs],
    race: [...value.race],
    sex: [...value.sex],
    timeInMs: [...value.timeInMs],
    weekday: [...value.weekday],
  };
}

function categoryIsModified(
  current: Array<number | string>,
  initial: Array<number | string>,
): boolean {
  return (
    current.length !== initial.length ||
    current.some((value, index) => value !== initial[index])
  );
}

function rangeIsModified(
  current: NumericRange,
  initial: NumericRange,
  extra = false,
): boolean {
  return current[0] !== initial[0] || current[1] !== initial[1] || extra;
}

function cancelRequest(): void {
  if (requestTimer) clearTimeout(requestTimer);
  requestTimer = null;
  requestController?.abort();
  requestController = null;
}

async function load(): Promise<void> {
  const currentLoadId = ++loadId;
  cancelRequest();
  state.value = "loading";
  notPublished.value = false;
  records.value = null;
  defaults.value = null;
  filters.value = null;

  try {
    const loaded = await loadShootingRecords(dataBaseUrl, props.year);
    if (currentLoadId !== loadId) return;

    const initialFilters = createShootingFilterState(loaded.rows);
    records.value = loaded;
    filteredRows.value = loaded.rows;
    defaults.value = initialFilters;
    filters.value = cloneFilters(initialFilters);
    state.value = "ready";
    void checkOverlays();
  } catch (error) {
    if (currentLoadId === loadId) {
      notPublished.value = error instanceof DataNotPublishedError;
      state.value = "error";
    }
  }
}

function updateRange(
  dimension: ShootingRangeDimension,
  value: NumericRange,
): void {
  if (!filters.value) return;
  filters.value = { ...filters.value, [dimension]: value };
}

function trackRangeChange(
  dimension: ShootingRangeDimension,
  value: NumericRange,
): void {
  track("filter_toggled", {
    filter: dimension,
    type: "slider",
    value,
  });
}

function updateExcludeUnknownAge(value: boolean): void {
  if (!filters.value) return;
  track("filter_toggled", {
    enabled: value,
    filter: "age",
    type: "slider",
    value: filters.value.age,
  });
  filters.value = { ...filters.value, excludeUnknownAge: value };
}

function updateBooleanFilter(filter: "fatalOnly", event: Event): void {
  if (!filters.value) return;
  const enabled = (event.target as HTMLInputElement).checked;
  track("filter_toggled", {
    enabled,
    filter: "fatal",
    type: "switch",
  });
  filters.value = {
    ...filters.value,
    [filter]: enabled,
  };
}

function updateCategory(
  dimension: ShootingCategoryDimension,
  values: Array<number | string>,
): void {
  if (!filters.value) return;
  const previous = new Set<number | string>(filters.value[dimension]);
  const next = new Set<number | string>(values);
  for (const value of new Set([...previous, ...next])) {
    if (previous.has(value) === next.has(value)) continue;
    track("filter_toggled", {
      enabled: next.has(value),
      filter: dimension,
      type: "checkbox",
      value,
    });
  }
  filters.value = {
    ...filters.value,
    [dimension]: values,
  } as ShootingFilterState;
}

function resetFilter(dimension: ShootingRangeDimension): void {
  if (!filters.value || !defaults.value) return;
  filters.value = {
    ...filters.value,
    [dimension]: [...defaults.value[dimension]],
    ...(dimension === "age" ? { excludeUnknownAge: false } : {}),
  };
}

function resetCategory(dimension: ShootingCategoryDimension): void {
  if (!filters.value || !defaults.value) return;
  filters.value = {
    ...filters.value,
    [dimension]: [...defaults.value[dimension]],
  };
}

function resetAllFilters(): void {
  if (!defaults.value) return;
  filters.value = cloneFilters(defaults.value);
}

function replaceMapLayers(next: MapLayerId[]): void {
  const value = formatMapLayersParam(next);
  const isDefault = value === formatMapLayersParam(DEFAULT_MAP_LAYERS);
  void router.replace({
    query: {
      ...route.query,
      layers: isDefault ? undefined : value,
    },
  });
}

function updateMapLayers(values: Array<number | string>): void {
  const previous = new Set(selectedToggleableLayers.value);
  const next = mapLayerItems
    .map((item) => item.value as ToggleableMapLayerId)
    .filter((value) => values.includes(value));
  trackMapLayerChanges(previous, new Set(next));
  savedToggleableLayers.value = next;
  if (!boundaryLayer.value) replaceMapLayers(next);
}

function selectOnlyMapLayer(value: number | string): void {
  const layer = value as ToggleableMapLayerId;
  if (boundaryLayer.value) {
    track("choropleth_changed", {
      layer: null,
      previous_layer: boundaryLayer.value,
    });
  }
  trackMapLayerChanges(
    new Set(selectedToggleableLayers.value),
    new Set([layer]),
  );
  savedToggleableLayers.value = [layer];
  replaceMapLayers([layer]);
}

function trackMapLayerChanges(
  previous: Set<ToggleableMapLayerId>,
  next: Set<ToggleableMapLayerId>,
): void {
  for (const { value } of mapLayerItems) {
    const layer = value as ToggleableMapLayerId;
    if (previous.has(layer) === next.has(layer)) continue;
    track("map_layer_changed", {
      layer,
      visible: next.has(layer),
    });
  }
}

function formatBoundaryOpacity(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function updateBoundaryLayer(value: string): void {
  track("choropleth_changed", {
    layer: value || null,
    previous_layer: boundaryLayer.value,
  });
  if (value) {
    const current = getToggleableMapLayers(props.layers);
    if (current.length > 0) savedToggleableLayers.value = current;
    replaceMapLayers([value as BoundaryMapLayerId]);
    return;
  }
  replaceMapLayers(savedToggleableLayers.value);
}

function handleAddressSelect(result: AddressResult): void {
  if (searchTimer) clearTimeout(searchTimer);
  searchLocation.value = result;
  searchTimer = setTimeout(() => {
    searchLocation.value = null;
    searchResetKey.value += 1;
    searchTimer = null;
  }, 10_000);
}

function clearAddress(): void {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = null;
  searchLocation.value = null;
}

onMounted(load);

onBeforeUnmount(() => {
  loadId += 1;
  queryId += 1;
  if (queryTimer) clearTimeout(queryTimer);
  cancelRequest();
  if (searchTimer) clearTimeout(searchTimer);
});
</script>

<template>
  <div
    class="civic-dashboard-browser-explorer"
    :aria-busy="state === 'loading' ? undefined : 'false'"
  >
    <DashboardExplorerLoading v-if="state === 'loading'" :year="year" />

    <div
      v-else-if="state === 'error'"
      class="civic-legacy-explorer-state"
      role="status"
      aria-live="polite"
    >
      <strong v-if="notPublished">
        The detailed records are not published at the data address yet.
      </strong>
      <strong v-else>Detailed records are temporarily unavailable.</strong>
      <button class="usa-button" type="button" @click="load">Try again</button>
    </div>

    <template v-else-if="records && defaults && filters">
      <div
        class="civic-legacy-map-explorer civic-dashboard-map-filter-stage"
        aria-busy="false"
      >
        <div class="civic-legacy-map-view">
          <DashboardPointMap
            :data-base-url="dataBaseUrl"
            :boundary-opacity="boundaryOpacity"
            :fatal-only="filters.fatalOnly"
            :initial-view="initialView"
            :layers="layers"
            :records="filteredRecords"
            :search-location="searchLocation"
            :year="year"
          />
          <div class="civic-legacy-address-search">
            <DashboardAddressSearch
              :reset-key="searchResetKey"
              @clear="clearAddress"
              @select="handleAddressSelect"
            />
          </div>
        </div>

        <aside
          id="filters"
          class="civic-legacy-sidebar"
          aria-label="Map filters and controls"
          tabindex="-1"
        >
          <div class="civic-legacy-sidebar__header">
            <p class="civic-legacy-sidebar__count" aria-live="polite">
              Showing locations for
              <span>
                {{ filteredRecords.points.features.length.toLocaleString() }}
              </span>
              shooting victim{{
                filteredRecords.points.features.length === 1 ? "" : "s"
              }}
            </p>
            <p
              class="civic-legacy-sidebar__note"
              :class="{
                'civic-legacy-sidebar__note--empty': missingLocationCount === 0,
              }"
              :aria-hidden="missingLocationCount === 0 ? 'true' : undefined"
            >
              Note: {{ missingLocationCount.toLocaleString() }} victim{{
                missingLocationCount === 1 ? "" : "s"
              }}
              not shown due to missing locations
            </p>
            <div class="civic-legacy-sidebar__actions">
              <DashboardDownloadPanel
                :all-rows="records.rows"
                :data-base-url="dataBaseUrl"
                :filtered-rows="filteredRows"
                :filled-overlays="filledOverlays"
                :mapped-overlays="availableOverlays"
              />
              <button
                class="civic-legacy-action-button"
                type="button"
                :disabled="!filtersActive"
                @click="resetAllFilters"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path
                    d="M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.87 5.87 0 0 1 6 12c0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z"
                  />
                </svg>
                Reset All Filters
              </button>
            </div>
          </div>

          <div class="civic-legacy-sidebar__scroll">
            <section
              class="civic-legacy-sidebar__section"
              aria-labelledby="map-layers-heading"
            >
              <h2 id="map-layers-heading">Map Layers</h2>
              <div class="civic-legacy-sidebar__rule"></div>
              <DashboardCheckboxFilter
                id="dashboard-map-layer"
                label="Map layers"
                :default-values="DEFAULT_MAP_LAYERS"
                :disabled="boundaryLayer !== null"
                :items="mapLayerItems"
                :only-disabled="false"
                :resettable="false"
                :selected-values="selectedToggleableLayers"
                @select-only="selectOnlyMapLayer"
                @update:selected-values="updateMapLayers"
              />
              <div
                class="civic-dashboard-boundary-control civic-dashboard-boundary-control--compact"
              >
                <CivicSelectField
                  id="dashboard-boundary-layer"
                  clearable
                  floating-label
                  label="Choropleth Layer"
                  tone="inverse"
                  :model-value="boundaryLayer ?? ''"
                  :options="boundaryLayerOptions"
                  hint="Choose a geography to aggregate the data by"
                  @update:model-value="updateBoundaryLayer"
                />
                <CivicRangeField
                  v-if="boundaryLayer"
                  id="dashboard-boundary-opacity"
                  v-model="boundaryOpacity"
                  density="compact"
                  label="Opacity"
                  :min="0"
                  :max="0.5"
                  :step="0.01"
                  :format-value="formatBoundaryOpacity"
                  tone="inverse"
                />
              </div>
            </section>

            <section
              class="civic-legacy-sidebar__section"
              aria-labelledby="record-filters-heading"
            >
              <h2 id="record-filters-heading">Filters</h2>
              <div class="civic-legacy-sidebar__rule"></div>

              <div class="civic-legacy-switches">
                <div class="usa-checkbox">
                  <input
                    id="dashboard-fatal-filter"
                    class="usa-checkbox__input"
                    type="checkbox"
                    :checked="filters.fatalOnly"
                    @change="updateBooleanFilter('fatalOnly', $event)"
                  />
                  <label class="usa-checkbox__label" for="dashboard-fatal-filter">
                    Fatal shootings only
                  </label>
                </div>
              </div>

              <DashboardFilterPanel
                title="Gender"
                :modified="categoryIsModified(filters.sex, defaults.sex)"
                @reset="resetCategory('sex')"
              >
                <DashboardCheckboxFilter
                  id="dashboard-gender-filter"
                  label="Gender"
                  :default-values="defaults.sex"
                  :items="sexItems"
                  :resettable="false"
                  :selected-values="filters.sex"
                  @select-only="updateCategory('sex', [$event])"
                  @update:selected-values="updateCategory('sex', $event)"
                />
              </DashboardFilterPanel>
              <DashboardFilterPanel
                title="Race/Ethnicity"
                :modified="categoryIsModified(filters.race, defaults.race)"
                @reset="resetCategory('race')"
              >
                <DashboardCheckboxFilter
                  id="dashboard-race-filter"
                  label="Race/Ethnicity"
                  :default-values="defaults.race"
                  :items="raceItems"
                  :resettable="false"
                  :selected-values="filters.race"
                  @select-only="updateCategory('race', [$event])"
                  @update:selected-values="updateCategory('race', $event)"
                />
              </DashboardFilterPanel>
              <DashboardFilterPanel
                title="Day of Week"
                :modified="categoryIsModified(filters.weekday, defaults.weekday)"
                @reset="resetCategory('weekday')"
              >
                <DashboardCheckboxFilter
                  id="dashboard-weekday-filter"
                  :columns="2"
                  label="Day of Week"
                  :default-values="defaults.weekday"
                  :items="weekdayItems"
                  :resettable="false"
                  :selected-values="filters.weekday"
                  @select-only="updateCategory('weekday', [$event])"
                  @update:selected-values="updateCategory('weekday', $event)"
                />
              </DashboardFilterPanel>
              <DashboardFilterPanel
                title="Time of Day"
                :modified="rangeIsModified(filters.timeInMs, defaults.timeInMs)"
                @reset="resetFilter('timeInMs')"
              >
                <DashboardRangeFilter
                  id="dashboard-time-filter"
                  label="Time of Day"
                  format="time"
                  :bins="timeHistogram"
                  :default-range="defaults.timeInMs"
                  :range="filters.timeInMs"
                  :resettable="false"
                  :step="60_000"
                  @change="trackRangeChange('timeInMs', $event)"
                  @update:range="updateRange('timeInMs', $event)"
                />
              </DashboardFilterPanel>
              <DashboardFilterPanel
                title="Date"
                :modified="rangeIsModified(filters.dateInMs, defaults.dateInMs)"
                @reset="resetFilter('dateInMs')"
              >
                <DashboardRangeFilter
                  id="dashboard-date-filter"
                  label="Date"
                  format="date"
                  :include-year="year === null"
                  :bins="dateHistogram"
                  :default-range="defaults.dateInMs"
                  :range="filters.dateInMs"
                  :resettable="false"
                  :step="86_400_000"
                  @change="trackRangeChange('dateInMs', $event)"
                  @update:range="updateRange('dateInMs', $event)"
                />
              </DashboardFilterPanel>
              <DashboardFilterPanel
                title="Age"
                :modified="rangeIsModified(filters.age, defaults.age, filters.excludeUnknownAge)"
                @reset="resetFilter('age')"
              >
                <DashboardRangeFilter
                  id="dashboard-age-filter"
                  label="Age"
                  format="age"
                  :bins="ageHistogram"
                  :default-range="defaults.age"
                  :exclude-missing="filters.excludeUnknownAge"
                  :range="filters.age"
                  :resettable="false"
                  :step="1"
                  show-exclude-missing
                  @change="trackRangeChange('age', $event)"
                  @update:exclude-missing="updateExcludeUnknownAge"
                  @update:range="updateRange('age', $event)"
                />
              </DashboardFilterPanel>
            </section>
          </div>
        </aside>
      </div>
    </template>

    <DashboardCategoryCharts
      :rows="filteredRows"
      :state="state"
      :summary="liveSummary ?? initialCategorySummary"
    />
  </div>
</template>
