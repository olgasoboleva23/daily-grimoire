<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, watch } from "vue";
import { useDashboardLoad } from "#/shared/lib/useDashboardLoad.js";
import { addDays } from "#/shared/lib/dates.js";
import { useModelRange } from "#/shared/db/useModelRange.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiFailed from "#/shared/ui/UiFailed.vue";
import { Journal, Measurement, readJournalRange } from "#/entities/weight/index.js";
import WeightForm from "./index.vue";

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const range = computed(() => ({ from: addDays(props.today, -29), to: props.today }));
const weights = useModelRange(Measurement, range, Measurement.readRange);
const journals = useModelRange(Journal, computed(() => ({ ...range.value, day: props.day })),
  readJournalRange);
const error = computed(() => weights.error.value || journals.error.value);

const ready = computed(() => !!weights.data.value && !!journals.data.value);
const loading = useDashboardLoad();
let shown = false;
watch([ready, error], ([loaded, problem]) => {
  if (loaded) shown = true;
  if (loaded || problem) loading.finish();
  else loading.start(shown);
}, { immediate: true });

function retry() {
  if (weights.error.value) weights.retry();
  if (journals.error.value) journals.retry();
}
</script>

<template>
  <UiCard :title="t('widgets.weight.title')">
    <UiFailed v-if="error" :text="error" @retry="retry" />
    <div v-else-if="!ready" class="ui-card__skeleton" />
    <KeepAlive>
      <WeightForm
        v-if="ready && !error"
        :records="weights.data.value"
        :journals="journals.data.value"
        :day="day"
        :today="today"
      />
    </KeepAlive>
  </UiCard>
</template>
