<!-- The calendar tab shows its header, missed tasks, days and task panel. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../../lib/calendarDate.js";
import { computed, inject, onDeactivated, provide, shallowRef, watch } from "vue";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";
import { clearDrag } from "../drag.js";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { dateFor, pickedDay } from "../../lib/tabState.js";
import CalendarHeader from "../CalendarHeader/index.vue";
import CalendarMissed from "../CalendarMissed/index.vue";
import CalendarGrid from "../CalendarGrid/index.vue";
import CalendarPanel from "../CalendarPanel/index.vue";
import DayDropFan from "../DayDropFan/index.vue";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const state = view.state;
const movingTask = shallowRef(null), target = shallowRef(null);
const restore = shallowRef(null);
const previewDay = computed(() =>
  Platform.isMobile && movingTask.value && !restore.value && ctx.value.days
    ? pickedDay(state, ctx.value) : null);
const applyLabel = computed(() => {
  const day = previewDay.value;

  if (!day) return "";
  if (day === ctx.value.today) return tr("planning.calendar.planToday");
  if (day < ctx.value.today) return tr("planning.calendar.completeOn", { date: calendarDate(day) });
  return tr("planning.calendar.planOn", { date: calendarDate(day) });
});
let back = null;

const pick = {
  target, previewDay,
  firstDay: null,
  setFirstDay(el) { pick.firstDay = el; },
  start(task) {
    back ??= { view: state.view, date: state.date, picked: state.picked };
    restore.value = null;
    target.value = null;
    state.view = "month";
    movingTask.value = task;
  },
  startRestore(task, onDate) {
    pick.start(task);
    restore.value = onDate;
  },
  restoring: computed(() => !!restore.value),
  cancel() {
    restore.value = null;
    movingTask.value = null;
    target.value = null;
    if (back) Object.assign(state, back);
    back = null;
  },
  choose(day) {
    if (!previewDay.value) return pick.place(day);
    state.picked = day;
    target.value = null;
  },
  async place(day) {
    const moving = movingTask.value, onDate = restore.value;
    const done = day < view.ctx.today;

    if (!moving || (onDate && done)) return;

    pick.cancel();
    if (onDate) return onDate(day);
    const task = view.task(moving.key);

    if (!task) return;
    const sound = done ? "snd_pickup_gem01.wav" : "snd_scroll_menu.wav";

    const saved = await view.actions.place(task, day, done);

    if (saved) void new AudioEngine(`${SOUNDS}/${sound}`).play({ gain: 0.25 });
    return saved;
  },
  jump(date) {
    if (!date || (restore.value && date < view.ctx.today)) return;
    if (previewDay.value) state.picked = date;
    target.value = date;
    state.date = dateFor(date, "month", view.ctx.today);
  },
};

provide("movingTask", movingTask);
provide("pick", pick);
watch(() => view.ctx, () => clearDrag(view));
watch(() => view.ctx.view, v => {
  if (v === "month") return;
  restore.value = null;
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
    :ref="view.calendarEl"
    :class="['ui-cal', `ui-cal--${ctx.view}`, { 'ui-cal--dragging': view.drag.active }]"
    @keydown.esc="movingTask && pick.cancel()"
  >
    <CalendarHeader />
    <CalendarMissed />
    <CalendarGrid />
    <CalendarPanel />
    <DayDropFan v-if="view.drag.active && view.drag.fan" />
  </div>
  <div
    v-if="previewDay"
    class="ui-cal__pick-actions ui-menu__rail ui-rail ui-rail--phone"
    role="group"
    :aria-label="tr('planning.calendar.moveTask')"
    @keydown.esc="pick.cancel"
  >
    <UiButton kind="chip" @click="pick.cancel">{{ tr("common.actions.cancel") }}</UiButton>
    <UiButton kind="chip" class="ui-grow" @click="pick.place(previewDay)">
      {{ applyLabel }}
    </UiButton>
  </div>
</template>
