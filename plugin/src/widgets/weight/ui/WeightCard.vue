<script setup>
import { addDays } from "#/shared/lib/dates.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import {
  journalRevision, readJournals, readWeightWindow, weightRevision,
} from "#/entities/weight/index.js";
import WeightForm from "./index.vue";

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
defineEmits(["drawn"]);

const changes = [weightRevision, journalRevision, () => props.today];

async function loadWeight() {
  const to = props.today, from = addDays(to, -29), day = props.day;
  const [records, journals] = await Promise.all([
    readWeightWindow(from, to), readJournals({ from, to, day }),
  ]);

  return { records, journals, day, today: to };
}
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :card="{ title: 'Weight' }"
    :load="loadWeight"
    :stores="changes"
  >
    <WeightForm v-bind="data" @drawn="$emit('drawn')" />
  </UiWidget>
</template>
