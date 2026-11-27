<!-- Dashboard Cycle card and its refresh sources. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadCycle } from "../lib/cycle.js";
import { useCycleStore } from "#/entities/cycle/index.js";
import CycleWidget from "./CycleWidget.vue";

const cycleStore = useCycleStore();
</script>

<template>
  <UiWidget
    v-slot="state"
    :card="{ title: 'Cycle' }"
    :load="loadCycle"
    :stores="[() => cycleStore.log, () => cycleStore.period]"
  >
    <CycleWidget :state="state" />
  </UiWidget>
</template>
