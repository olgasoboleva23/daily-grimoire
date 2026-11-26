<!-- Dashboard Weight card and its refresh sources. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadWeight } from "../model/store/weight.js";
import { cycleStore } from "#/entities/cycle/index.js";
import { weightStore } from "#/entities/weight/index.js";
import { JOURNALS } from "#/shared/config/index.js";
import WeightForm from "./index.vue";
</script>

<template>
  <UiWidget
    v-slot="state"
    :card="{ title: 'Weight' }"
    :load="loadWeight"
    :stores="[weightStore.log, cycleStore.log]"
    :watches="[`${JOURNALS}/`]"
  >
    <WeightForm :state="state" />
  </UiWidget>
</template>
