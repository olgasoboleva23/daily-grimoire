<!-- Dashboard Cycle card and its refresh sources. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadCycle } from "../model/store/cycle.js";
import { cycleStore } from "#/entities/cycle/index.js";
import CycleWidget from "./CycleWidget.vue";
</script>

<template>
  <UiWidget
    v-slot="state"
    :card="{ title: 'Cycle' }"
    :load="loadCycle"
    :stores="[cycleStore.log]"
  >
    <CycleWidget :state="state" />
  </UiWidget>
</template>
