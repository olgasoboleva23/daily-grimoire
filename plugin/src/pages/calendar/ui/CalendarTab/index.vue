<!-- The calendar tab's page (view.ts mounts it): the header's rows, "Missed?", the days, the bottom
     panel; the words while there's nothing to draw ("waiting for Dataview…") -->
<script setup>
import { computed, inject, onDeactivated, provide, shallowRef, watch } from "vue";
import { clearDrag } from "../drag.js";
import CalendarHeader from "../CalendarHeader/index.vue";
import CalendarMissed from "../CalendarMissed/index.vue";
import CalendarGrid from "../CalendarGrid/index.vue";
import CalendarPanel from "../CalendarPanel/index.vue";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const movingTask = shallowRef(null);
provide("movingTask", movingTask);
watch(() => view.ctx, () => clearDrag(view));
watch(() => view.ctx.view, () => { movingTask.value = null; });
onDeactivated(() => { clearDrag(view); movingTask.value = null; });
</script>

<template>
  <template v-if="ctx.say">{{ ctx.say }}</template>
  <div
    v-else
    :class="['ui-cal', `ui-cal--${ctx.view}`]"
    @keydown.esc="movingTask = null"
  >
    <CalendarHeader />
    <CalendarMissed />
    <CalendarGrid />
    <CalendarPanel />
  </div>
</template>
