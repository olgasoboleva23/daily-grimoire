<!-- Life Areas: the radar of XP per area, the caption under it -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadLifeAreas } from "../../model/store/xp.js";
import { taskStore } from "#/entities/task/index.js";
import UiChart from "#/shared/ui/UiChart/index.vue";
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :card="{ title: 'Life Areas' }"
    :load="loadLifeAreas"
    :dataview="[]"
    :stores="[taskStore.version]"
  >
    <UiChart :config="data.chart" />
    <div class="ui-areas__caption ui-text-center">last 4 weeks</div>
  </UiWidget>
</template>
