import "./stubs/dom.mjs";
import { fixtureItem, fixtureOccurrences } from "./stubs/task-data.mjs";

import { DEFAULT } from "#/pages/calendar/lib/tabState.js";
import { CalendarAreaGrouping } from "#/pages/calendar/model/calendarAreaGrouping.js";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { Task } from "#/entities/task/index.js";
import { MASTER } from "#/shared/config/index.js";

let mount, reactive, shallowReactive, nextTick, Panel, CalendarData, calendarTaskInfo;
const DAY = "2026-11-13";
const records = {
  1: { name: "Training", variants: ["Core", "Arms"], goal: "workout", difficulty: "medium", area: "body" },
};
const line = () => `- [ ] 1 [repeat:: every week on Monday, Wednesday, Friday when done] [due:: ${DAY}]`;

before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  ({ reactive, shallowReactive, nextTick } = await import("vue"));
  Panel = (await import("#/pages/calendar/ui/CalendarPanel/index.vue")).default;
  ({ calendarTaskInfo } = await import("#/pages/calendar/lib/calendar.js"));
  ({ CalendarData } = await import("#/pages/calendar/model/calendarData.js"));
});

function draw(active = "Core", recs = records, paused = false) {
  const info = vault();
  const settingsStore = { areas: [], areaIcons: { body: "🌺" }, areaMap: { body: "Body" }, areaColors: {} };
  const context = (id, all, pause) => {
    const task = { id: 1, status: " ", text: line().slice(6).replace(pause ? / \[due:: [^\]]+\]/ : /$^/, ""), rec: { ...all[1], current_variant: id }, path: MASTER, line: 0 };
    const tasks = [task, { ...task, line: 1, status: "x", text: "1 [completion:: 2026-11-09]" }].map(fixtureItem);
    return { today: DAY, TASKS: {}, settingsStore, areas: new CalendarAreaGrouping(settingsStore), infos: new Map(), records: new Map([[1, all[1]]]),
      model: new CalendarData({ tasks, catalog: [tasks[0].task], days: [DAY], today: DAY }),
      actions: { canSkip: () => !pause } };
  };
  const state = reactive({ ...DEFAULT, recurrence: "regular" });
  const view = shallowReactive({ state, ctx: context(active, recs, paused), drag: {},
    actions: {}, task: () => null,
    info(t) { return calendarTaskInfo(t, view.ctx, info.app); },
  });
  const w = mount(Panel, { global: { provide: { calendar: view, pick: {} } } });
  return { w, update: (id, all = recs, pause = false) => { state.taskStatus = pause ? "paused" : "active"; view.ctx = context(id, all, pause); } };
}

test("Regulars shows one task, its variants, the upcoming name and common history", async () => {
  const { w, update } = draw();
  assert.equal(w.findAll(".ui-task-card").length, 1);
  assert.match(w.find(".ui-task-card__text").text(), /Training/);
  assert.match(w.text(), /Core ↔ Arms/);
  assert.match(w.text(), /next: Core · Nov 13/);
  assert.match(w.text(), /done 1×/);
  update("Arms"); await nextTick();
  assert.match(w.text(), /next: Arms · Nov 13/);
  update("Arms", records, true); await nextTick();
  assert.match(w.text(), /next: Arms · ⏸ paused/);
  w.unmount();
});
