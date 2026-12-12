<script setup>
import { computed, shallowRef, watchEffect } from "vue";
import { addDays } from "#/shared/lib/dates.js";
import { useModelWindow } from "#/shared/db/useModelWindow.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiFailed from "#/shared/ui/UiFailed.vue";
import { Journal, Measurement } from "#/entities/weight/index.js";
import WeightForm from "./index.vue";

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const range = computed(() => ({ from: addDays(props.today, -29), to: props.today }));
const weights = useModelWindow(Measurement, range);
const journals = useModelWindow(Journal, computed(() => ({ ...range.value, day: props.day })));
const error = computed(() => weights.error.value || journals.error.value);

const displayed = shallowRef(null);
watchEffect(() => {
  if (weights.data.value && journals.data.value) displayed.value = {
    records: weights.data.value, journals: journals.data.value, day: props.day, today: props.today,
  };
});

function retry() {
  if (weights.error.value) weights.retry();
  if (journals.error.value) journals.retry();
}
</script>

<template>
  <UiCard title="Weight">
    <UiFailed v-if="error" :text="error" @retry="retry" />
    <WeightForm v-else-if="displayed" v-bind="displayed" />
    <div v-else class="ui-card__skeleton" />
  </UiCard>
</template>
