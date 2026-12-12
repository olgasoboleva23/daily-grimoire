<!-- Dashboard Cycle card and its refresh sources. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadCycle } from "../lib/cycle.js";
import { useCycleStore } from "#/entities/cycle/index.js";
import CycleWidget from "./CycleWidget.vue";

const cycleStore = useCycleStore();
</script>

<template>
  <UiWidget
    v-slot="state"
    :card="{ title: t('widgets.cycle.title') }"
    :load="loadCycle"
    :stores="[() => cycleStore.log, () => cycleStore.period]"
  >
    <CycleWidget :state="state" />
  </UiWidget>
</template>
