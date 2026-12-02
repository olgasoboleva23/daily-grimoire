<!-- ✓N / 🔁N: hidden tasks, with their names in the tooltip. -->
<script setup>
import UiIcon from "#/shared/ui/UiIcon.vue";
import { vTip } from "#/shared/ui/tooltip.js";
import { computed, inject } from "vue";

const props = defineProps({
  done: { type: Array, required: true },
  repeats: { type: Array, required: true },
});
const view = inject("calendar");
const marks = computed(() => [["✓", props.done], ["🔁", props.repeats]]
  .filter(([, entries]) => entries.length)
  .map(([symbol, entries]) => ({
    symbol, count: entries.length, title: entries.map(e => view.info(e.t).label).join("\n"),
  })));
</script>

<template>
  <div v-if="marks.length" class="ui-cal__marks ui-flex ui-gap-m">
    <span v-for="mark in marks" :key="mark.symbol" v-tip="mark.title">
      <UiIcon v-if="mark.symbol === '✓'" name="done" /><span v-else>{{ mark.symbol }}</span>{{
        mark.count
      }}
    </span>
  </div>
</template>
