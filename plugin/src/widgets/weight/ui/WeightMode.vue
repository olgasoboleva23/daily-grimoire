<!-- the weight: the last value and the change vs a week ago, a field for today (v-model: what's
     typed; @save), the 30-day line, ✦ list -->
<script setup>
import { t, tm } from "#/shared/i18n/index.js";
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
    ({ id, date, inputValue: kg, value: t("widgets.weight.amount", { kg }) }));

  return openHistory(t("widgets.weight.history"), entries, {
    exportData: {
      name: "weight",
      example: tm("widgets.weight.exportExample"),
      /** @param {typeof entries[number]} row */
      fields: row => ({ date: row.date, kg: row.inputValue }),
    },
    editor: {
      title: t("widgets.weight.edit"),
      input: { ...INPUT, placeholder: t("widgets.weight.kg"),
        "aria-label": t("widgets.weight.kgField") },
      /** @param {{id: number, date: string}} row @param {string | number} value */
      save(row, value) { return logWeight(value, row.id, row.date); },
    },
  });
}

const INPUT = {
  name: "kg", type: "number", step: "0.1", inputmode: "decimal",
    placeholder: t("widgets.weight.todayKg"),
};
</script>

<template>
  <div class="ui-weight__head">
    <template v-if="weight.last">
      <span class="ui-weight__now">{{ weight.last.kg }} {{ t("widgets.weight.kg") }}</span>
      <span
        v-if="weight.change !== null"
        class="ui-weight__delta"
      >{{ weight.change }} {{ t("widgets.weight.weekChange") }}</span>
    </template>
    <span v-else class="ui-weight__delta">{{ t("common.status.noEntries") }}</span>
  </div>
  <UiAddForm
    v-model="kg"
    :input="INPUT"
    :submit="t('common.actions.save')"
    @submit="$emit('save')"
  />
  <UiChart v-if="weight.chart" :config="weight.chart" />
  <UiButton
    kind="pill"
    class="ui-weight__list"
    @click="history"
  >{{ t("widgets.journal.list") }}</UiButton>
</template>
