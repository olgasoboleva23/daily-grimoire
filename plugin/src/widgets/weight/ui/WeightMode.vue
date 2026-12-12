<!-- the weight: the last value and the change vs a week ago, a field for today (v-model: what's
     typed; @save), the 30-day line, ✦ list -->
<script setup>
// @ts-check
import UiAddForm from "#/shared/ui/UiAddForm/index.vue";
import UiChart from "#/shared/ui/UiChart/index.vue";
import { openHistory } from "#/shared/ui/Window/index.ts";
import { logWeight, Measurement } from "#/entities/weight/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";

/** @typedef {import("../model/weightOverview.js").WeightOverview["weight"]} WeightSummary */
defineProps({
  weight: { type: /** @type {import("vue").PropType<WeightSummary>} */ (Object), required: true },
});
defineEmits(["save"]);
const kg = defineModel({
  type: /** @type {import("vue").PropType<string | number>} */ ([String, Number]), default: "",
});

async function history() {
  const records = await Measurement.history();
  const entries = records.map(({ id, date, kg }) =>
    ({ id, date, inputValue: kg, value: `${kg} kg` }));

  return openHistory("Weight history", entries, {
    editor: {
      title: "Изменить вес",
      input: { ...INPUT, placeholder: "кг", "aria-label": "Вес, кг" },
      /** @param {{id: number, date: string}} row @param {string | number} value */
      save(row, value) { return logWeight(value, row.id, row.date); },
    },
  });
}

const INPUT = {
  name: "kg", type: "number", step: "0.1", inputmode: "decimal", placeholder: "today, kg",
};
</script>

<template>
  <div class="ui-weight__head">
    <template v-if="weight.last">
      <span class="ui-weight__now">{{ weight.last.kg }} kg</span>
      <span
        v-if="weight.change !== null"
        class="ui-weight__delta"
      >{{ weight.change }} vs week ago</span>
    </template>
    <span v-else class="ui-weight__delta">no entries yet</span>
  </div>
  <UiAddForm
    v-model="kg"
    :input="INPUT"
    submit="Save"
    @submit="$emit('save')"
  />
  <UiChart v-if="weight.chart" :config="weight.chart" />
  <UiButton
    kind="pill"
    class="ui-weight__list"
    @click="history"
  >✦ list</UiButton>
</template>
