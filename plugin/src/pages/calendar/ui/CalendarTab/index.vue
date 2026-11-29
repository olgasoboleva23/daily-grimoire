<!-- The calendar tab's page (view.ts mounts it): the header's rows, "Missed?", the days, the bottom
     panel; the words while there's nothing to draw ("waiting for Dataview…") -->
<script setup>
import { computed, inject, provide, shallowRef } from "vue";
import DayDropFan from "../DayDropFan/index.vue";
import CalendarHeader from "../CalendarHeader/index.vue";
import CalendarMissed from "../CalendarMissed/index.vue";
import CalendarGrid from "../CalendarGrid/index.vue";
import CalendarPanel from "../CalendarPanel/index.vue";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const monthMove = shallowRef(null);
provide("monthMove", monthMove);
</script>

<template>
  <template v-if="ctx.say">{{ ctx.say }}</template>
  <div
    v-else
    :class="['ui-cal', `ui-cal--${ctx.view}`, { 'ui-cal--dragging': view.drag.active }]"
    @keydown.esc="monthMove = null"
  >
    <CalendarHeader />
    <CalendarMissed />
    <CalendarGrid />
    <CalendarPanel />
    <DayDropFan v-if="view.drag.active && view.drag.fan" />
  </div>
</template>
