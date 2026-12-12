<!-- Hidden tasks by status, with their names in the tooltip. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { vTip } from "#/shared/ui/tooltip.js";
import { computed, inject } from "vue";

const props = defineProps({
  done: { type: Array, required: true },
  skipped: { type: Array, required: true },
  repeats: { type: Array, required: true },
});
const view = inject("calendar");
const marks = computed(() => [
  ["done", props.done], ["skipped", props.skipped], ["🔁", props.repeats],
]
  .filter(([, entries]) => entries.length)
  .map(([symbol, entries]) => {
    const labels = entries.map(e => view.info(e.t).label);

    if (symbol === "skipped")
      labels.unshift(tr("planning.calendar.skippedCount", { count: entries.length }));

    return { symbol, count: entries.length, title: labels.join("\n") };
  }));
</script>

<template>
  <div v-if="marks.length" class="ui-cal__marks ui-flex ui-gap-m">
    <span
      v-for="mark in marks"
      :key="mark.symbol"
      v-tip="mark.title"
      class="ui-row"
    >
      <span v-if="mark.symbol === '🔁'">{{ mark.symbol }}</span>
      <UiIcon v-else :name="mark.symbol" aria-hidden="true" />{{ mark.count }}
    </span>
  </div>
</template>
