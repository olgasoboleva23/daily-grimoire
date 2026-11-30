<!-- The calendar tab's page (view.ts mounts it): the header's rows, "Missed?", the days, the bottom
     panel; the words while there's nothing to draw ("waiting for Dataview…") -->
<script setup>
import { computed, inject, onDeactivated, provide, shallowRef, watch } from "vue";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";
import { clearDrag } from "../drag.js";
import { dateFor } from "../../lib/tabState.js";
import CalendarHeader from "../CalendarHeader/index.vue";
import CalendarMissed from "../CalendarMissed/index.vue";
import CalendarGrid from "../CalendarGrid/index.vue";
import CalendarPanel from "../CalendarPanel/index.vue";
import DayDropFan from "../DayDropFan/index.vue";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const state = view.state;
const movingTask = shallowRef(null), target = shallowRef(null);
let back = null;

const pick = {
  target,
  start(task) {
    back = { view: state.view, date: state.date };
    state.view = "month";
    movingTask.value = task;
  },
  cancel() {
    movingTask.value = null;
    target.value = null;
    if (back) Object.assign(state, back);
    back = null;
  },
  place(day, done) {
    const moving = movingTask.value;

    pick.cancel();
    const task = moving && view.task(moving.key);

    if (!task) return;
    const sound = done ? "snd_pickup_gem01.wav" : "snd_scroll_menu.wav";

    void new AudioEngine(`${SOUNDS}/${sound}`).play({ gain: 0.25 });
    return view.actions.place(task, day, done);
  },
  jump(date) {
    if (!date) return;
    target.value = date;
    state.date = dateFor(date, "month", view.ctx.today);
  },
};

provide("movingTask", movingTask);
provide("pick", pick);
watch(() => view.ctx, () => clearDrag(view));
watch(() => view.ctx.view, v => {
  if (v === "month") return;
  movingTask.value = null;
  target.value = null;
  back = null;
});
onDeactivated(() => { clearDrag(view); pick.cancel(); });
</script>

<template>
  <template v-if="ctx.say">{{ ctx.say }}</template>
  <div
    v-else
    :class="['ui-cal', `ui-cal--${ctx.view}`, { 'ui-cal--dragging': view.drag.active }]"
    @keydown.esc="movingTask && pick.cancel()"
  >
    <CalendarHeader />
    <CalendarMissed />
    <CalendarGrid />
    <CalendarPanel />
    <DayDropFan v-if="view.drag.active && view.drag.fan" />
  </div>
</template>
