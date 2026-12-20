<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { useProjectStore } from "#/entities/project/index.js";
import { onActivated, provide, ref, shallowRef, watch } from "vue";
import { useNewDay, useRedraw } from "#/shared/lib/use.js";
import { app, tasksApi } from "#/shared/host/index.js";
import { useObsidian } from "#/shared/lib/vueApp.ts";
import { Task, useTaskStore } from "#/entities/task/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { calendarTaskInfo } from "../lib/calendar.js";
import { CalendarAreaGrouping } from "../model/calendarAreaGrouping.js";
import { CalendarData } from "../model/calendarData.js";
import { baseDate, shownDays } from "../lib/tabState.js";
import { makeActions } from "./actions.js";
import { dragState } from "./drag.js";
import CalendarTab from "./CalendarTab/index.vue";

const projectStore = useProjectStore();
const taskStore = useTaskStore();
const settingsStore = useSettingsStore();

defineOptions({ name: "CalendarPage" });
const props = defineProps({ state: { type: Object, required: true } });
const state = props.state, owner = useObsidian(), root = ref(null);
const data = shallowRef(build());
const { redraw, catchUp } = useRedraw(owner,
  () => !!root.value?.isConnected && root.value.isShown(), () => { data.value = build(); });
owner.register(watch([
  () => taskStore.ready, () => taskStore.foodIds,
  () => taskStore.occurrences, () => taskStore.catalog,
  () => projectStore.inProject, () => settingsStore.areaIcons, () => settingsStore.areaColors,
  () => state.date, () => state.view, () => state.area,
  () => state.showDone, () => state.showSkipped, () => state.showRepeats,
], redraw));
useNewDay(owner, redraw);
onActivated(catchUp);
const view = {
  state, drag: dragState(), calendarEl: shallowRef(null),
  get page() { return root.value; },
  get ctx() { return data.value; },
  get actions() { return data.value.actions; },
  info: t => calendarTaskInfo(t, data.value, app),
  task(key) {
    const model = data.value.everything ?? data.value.model;
    const t = model && Task.findBySourceKey(key, model.all);

    if (!t) say(tr("planning.tasks.taskChanged"));
    return t;
  },
};
provide("calendar", view);

function build() {
  if (!taskStore.ready) return { say: tr("planning.calendar.readingTasks") };
  const today = todayYmd(), days = shownDays(state, today);
  const { occurrences: tasks, catalog } = taskStore;
  // the data, all of it or one area's tasks and pool items
  const data = (area) => new CalendarData({
    tasks, catalog, area,
    days, today, areaOrder: Object.keys(settingsStore.areaIcons),
    inProject: projectStore.inProject, foodIds: taskStore.foodIds,
  });
  const ctx = {
    state, today, days, base: baseDate(state, today), view: state.view,
    shown: { repeats: state.showRepeats, done: state.showDone, skipped: state.showSkipped },
    model: data(state.area),
    everything: state.area ? data(null) : null,   // the tabs' counts, whatever tab is picked
    settingsStore, areas: new CalendarAreaGrouping(settingsStore),
    TASKS: tasksApi(), infos: new Map(),
  };
  ctx.actions = makeActions(ctx);
  return ctx;
}
</script>

<template>
  <div ref="root" class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <CalendarTab />
  </div>
</template>
