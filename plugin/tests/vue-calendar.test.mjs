import "./stubs/dom.mjs";
import { fixtureCatalog, fixtureItem, fixtureOccurrences } from "./stubs/task-data.mjs";

import { fixtureTaskItems, setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { calendarTaskInfo } from "#/pages/calendar/lib/calendar.js";
import { CalendarAreaGrouping } from "#/pages/calendar/model/calendarAreaGrouping.js";
import { TasksPluginLine, Task, cancelPendingTaskActions } from "#/entities/task/index.js";
import { useProjectStore } from "#/entities/project/index.js";
import { Platform } from "obsidian";
import { test, before, mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { app, setApp } from "#/shared/host/index.js";
import { idTask } from "./stubs/idTask.mjs";

const projectStore = useProjectStore();

// The calendar page on Vue: a tick's 2 s, the folds, the panel's tab
const require = createRequire(import.meta.url);
const calendarDate = day => Intl.DateTimeFormat("en", {
  day: "numeric", month: "long", timeZone: "UTC",
}).format(new Date(day));
const TODAY = "2026-11-04";   // a Wednesday
let vue, Tab, data, actions, state, dragState, Component;
before(async () => {
  window.moment = require("moment");
  window.AudioContext = class { decodeAudioData() { return Promise.resolve(null); } };
  HTMLElement.prototype.isShown = () => true;
  setApp({
    metadataCache: { getFirstLinkpathDest: n => ({ path: n }), on: () => ({}) },
    vault: { getFileByPath: path => ({ path }), getResourcePath: f => f.path, on: () => ({}), adapter: { readBinary: async () => null } },
    workspace: { on: () => ({}), requestSaveLayout() {} },
    loadLocalStorage: () => null, saveLocalStorage() {}, commands: { executeCommandById() {} },
  });
  vue = await import("vue");
  Tab = (await import("#/pages/calendar/ui/CalendarTab/index.vue")).default;
  data = await import("#/pages/calendar/model/calendarData.js");
  actions = await import("#/pages/calendar/ui/actions.js");
  state = await import("#/pages/calendar/lib/tabState.js");
  ({ dragState } = await import("#/pages/calendar/ui/drag.js"));
  ({ Component } = await import("obsidian"));
});

let n = 0;
// the store's tasks, from a readable spec (idTask)
const task = (status, spec) => fixtureItem({ status, ...idTask(spec), path: "00 System/Data/Tasks/Master.md", line: n++ });
const TASKS = () => { n = 0; return [
  task(" ", "#area/body walk ![[leaf.webp]] [due:: 2026-11-04]"),
  task(" ", "#area/body #time/morning stretch [repeat:: every day] [due:: 2026-11-04]"),
  task(" ", "#area/base plan trip"),
  task(" ", "#area/mind read [repeat:: every week on Friday] [due:: 2026-11-06]"),
  task(" ", "#area/mind write [due:: 2026-11-04]"),
]; };
// the tab's Vue app on made-up data; `ticked`, `placed`, `moved`, `unplanned` collect what the writes get
function mount(over = {}, tasksApi = {}, source = { tasks: TASKS(), poolLines: [] }) {
  const { reactive, markRaw, createApp } = vue;
  const st = reactive({ ...state.readState(undefined), area: null, picked: null, ...over });
  const days = state.shownDays(st, TODAY), ticked = [], placed = [], moved = [], unplanned = [];
  const ctx = markRaw({
    state: st, today: TODAY, days, base: state.baseDate(st, TODAY), view: st.view,
    get shown() { return { repeats: st.showRepeats, done: st.showDone, skipped: st.showSkipped }; },
    everything: null, TASKS: tasksApi, infos: new Map(),
    model: new data.CalendarData({ ...source, catalog: fixtureCatalog(source), days, today: TODAY }),
    settingsStore: { areas: [{ key: "body", label: "🌺 Body", icon: "🌺", color: "#e8609a" }], areaIcons: {}, areaMap: {}, areaColors: {} },
  });
  ctx.areas = new CalendarAreaGrouping(ctx.settingsStore);
  ctx.actions = { ...actions.makeActions(ctx), tick: t => ticked.push(t),
    place: (t, day, done) => placed.push([t.text, day, done]), unplan: t => unplanned.push(t.text),
    reorder: (t, to, after, day, time) => moved.push([t.text, to?.text, after, day, time]) };
  const tab = new Component();   // the tab's Obsidian lifecycle

  tab.load();
  const view = { state: st, ctx, actions: ctx.actions, drag: dragState(), calendarEl: vue.shallowRef(null),
    info: t => calendarTaskInfo(t, ctx, app), task: k => Task.findBySourceKey(k, ctx.model.all) };
  const el = document.body.appendChild(document.createElement("div"));
  view.page = el;
  const vm = createApp(Tab).provide("calendar", view).provide("tabRoot", vue.shallowRef(el)).mount(el);
  return { el, st, ticked, placed, moved, unplanned, tab, view, pick: vm.$.provides.pick };
}
const box = (el, text) => [...el.querySelectorAll(".ui-cal__task--open")].find(r => r.textContent.includes(text))
  .querySelector("input");

test("the desktop week: seven octagons, today the tall one, long names clipped with a tip", async () => {
  const { el, view } = mount();
  const grid = el.querySelector("[data-part=grid]");
  assert.deepEqual([...grid.querySelectorAll(".ui-cal__day")].map(d => d.querySelector(".ui-cal__head").textContent),
    view.ctx.days.map(d => window.moment(d).format("ddd D")));
  const focus = el.querySelectorAll(".ui-cal__day--focus");
  assert.equal(focus.length, 1);
  assert.equal(focus[0].querySelector(".ui-cal__head").textContent, window.moment(TODAY).format("ddd D"));
  const rows = [...el.querySelectorAll(".ui-cal__task")];
  assert.ok(rows.length > 0);
  assert.ok(rows.every(r => r.querySelector(".ui-task__name")));
  assert.ok([...el.querySelectorAll(".ui-cal__day")].every(d => d.querySelector(":scope > .ui-cal__day-body")));
});

test("week and month add open Tasks with the selected day on desktop and phone", async t => {
  const { Search } = await import("#/shared/ui/Search/index.ts");
  t.mock.method(Search, "pickGrouped", async () => ({ name: "Walk", picks: { area: "body", difficulty: "easy" } }));
  const now = window.moment(TODAY).valueOf();
  t.mock.method(window.moment, "now", () => now);
  let capture;
  const previous = app.plugins;
  app.plugins = { plugins: { "obsidian-tasks-plugin": { apiV1: {
    editTaskLineModal: async line => { capture(line); return null; },
  } } } };
  t.after(() => { app.plugins = previous; Platform.isMobile = false; });
  for (const [day, doneOn] of [["2026-11-03", "2026-11-03"], [TODAY, null], ["2026-11-06", null]]) {
    for (const mode of ["week", "month"]) {
      for (const mobile of [false, true]) {
        Platform.isMobile = mobile;
        const calendar = mount({ view: mode, picked: day });
        const button = mobile ? calendar.el.querySelector(".ui-cal__day-add")
          : mode === "month" ? calendar.el.querySelector(`[data-day="${day}"] .ui-cal__day-add`)
            : calendar.el.querySelectorAll(".ui-cal__day-add")[calendar.view.ctx.days.indexOf(day)];
        assert.ok(button);
        const line = new Promise(resolve => { capture = resolve; });
        button.click();
        const task = new TasksPluginLine(await line);

        assert.equal(task.date, day);
        assert.equal(task.doneOn, doneOn);
        assert.equal(task.isDone, Boolean(doneOn));
        assert.equal(calendar.st.view, mode);
      }
    }
  }
});

test("a parent in the No date panel keeps its Other group and shows its role next to the name", () => {
  const records = new Map([[1, { name: "Физуха", subtasks: [2] }], [2, { name: "Тренировка" }]]);
  const tasks = fixtureOccurrences(fixtureTaskItems("Master.md", "- [ ] 1"), records);
  const { el } = mount({ taskList: "nodate" }, {}, { tasks, records, poolLines: [] });
  const panel = el.querySelector(".ui-cal__backlog-grid");
  assert.match(panel.textContent, /Other/);
  assert.match(panel.querySelector(".ui-task-card__text").textContent, /Физуха.*task with subtasks/);
});

test("a family keeps its occurrence order and counts a completed child even when hidden", async t => {
  countdown(t);
  const records = new Map([[1, { name: "Физуха", subtasks: [2, 3] }],
    [2, { name: "Тренировка · Arms" }], [3, { name: "Помыть голову" }]]);
  const lines = [`- [ ] 1 [due:: ${TODAY}]`, `    - [ ] 2 [due:: ${TODAY}]`,
    `    - [x] 3 [due:: ${TODAY}] [completion:: ${TODAY}]`];
  const tasks = fixtureOccurrences(fixtureTaskItems("Master.md", lines.join("\n")), records);
  for (const phone of [false, true]) {
    Platform.isMobile = phone;
    try {
      const { el, st, ticked } = mount({ showDone: true }, {}, { tasks, records, poolLines: [] });
      const family = el.querySelector(".ui-cal__family");
      const names = () => [...family.querySelectorAll(".ui-cal__branch .ui-task__name")].map(el => el.textContent);
      assert.deepEqual(names(), ["Тренировка · Arms", "Помыть голову"]);
      assert.equal(family.querySelectorAll(".ui-cal__family-progress .is-done").length, 1);
      st.showDone = false;
      await vue.nextTick();
      assert.deepEqual(names(), ["Тренировка · Arms"]);
      assert.equal(family.querySelector(".ui-cal__family-count").textContent.trim(), "1/2");
      family.querySelector(".ui-cal__branch input").click();
      t.mock.timers.tick(5000);
      assert.deepEqual(ticked.map(task => task.taskId), [2]);
      await vue.nextTick();
    } finally { Platform.isMobile = false; }
  }
});

test("week and month show the saved steps as read-only branches of one calendar task", async t => {
  const steps = [{ id: 9, name: "Clear the table" }, { id: 3, name: "Sweep", sticker: { id: 1, path: "Assets/broom.webp" } }];
  const records = new Map([[1, { name: "Kitchen", composition_mode: "steps", steps }]]);
  const tasks = fixtureOccurrences(fixtureTaskItems("Master.md", `- [ ] 1 [due:: ${TODAY}]`), records);
  t.after(() => { Platform.isMobile = false; });
  for (const phone of [false, true]) {
    Platform.isMobile = phone;
    for (const mode of ["week", "month"]) {
      const { el, view, pick } = mount({ view: mode, picked: TODAY }, {}, { tasks, records, poolLines: [] });
      const family = el.querySelector('.ui-cal__family[aria-label="Kitchen"]');
      const branches = [...family.querySelectorAll(".ui-cal__branch")];
      assert.deepEqual(branches.map(row => row.textContent.trim()), ["Clear the table", "Sweep"]);
      assert.equal(branches[1].querySelector("img").getAttribute("src"), "Assets/broom.webp");
      assert.ok(branches.every(row => !row.querySelector("button, input, [role=checkbox]")));
      assert.equal(family.querySelector("[role=progressbar]"), null);
      assert.equal(view.ctx.model.dayLoad(TODAY).total, 1);
      if (phone) {
        pick.start(view.info(tasks[0]));
        await vue.nextTick();
        assert.equal(el.querySelector(".ui-cal__branch"), null);
      }
    }
  }
});

test("today's date sits in a medallion and each day's load under its date", () => {
  {
    const { el, view } = mount();
    const medal = el.querySelectorAll(".ui-cal__head--medal");
    assert.equal(medal.length, 1);
    assert.ok(medal[0].closest(".ui-cal__day--focus"));
    assert.equal(medal[0].textContent, window.moment(TODAY).format("ddd D"));
    assert.ok(medal[0].querySelector("svg"));
    const days = [...el.querySelectorAll(".ui-cal__day")];
    assert.equal(days.length, 7);
    days.forEach((d, i) => {
      const { done, total, stars } = view.ctx.model.dayLoad(view.ctx.days[i]);
      assert.equal(d.querySelector(".ui-cal__load").textContent.trim(), `${done}/${total} · ★${stars}`);
    });
  }
});

test("the focus layout focuses the week's first day when today is in another week", () => {
  const { el } = mount({ date: "2026-11-12" });
  const focus = el.querySelectorAll(".ui-cal__day--focus");
  assert.equal(focus.length, 1);
  assert.equal(focus[0].querySelector(".ui-cal__head").textContent, window.moment("2026-11-09").format("ddd D"));
});

test("the phone's week shows its picked day as the octagon with the medallion; its month a plain card", () => {
  Platform.isMobile = true;
  try {
    const { el } = mount({ picked: "2026-11-07" });
    assert.equal(el.querySelectorAll(".ui-cal__day").length, 1);
    assert.ok(el.querySelector(".ui-cal__day--focus"));
    assert.equal(el.querySelector(".ui-cal__head--medal").textContent, window.moment("2026-11-07").format("ddd D"));
    assert.ok(el.querySelector(".ui-cal__load"));
    assert.equal(el.querySelector(".ui-cal__phone-grid").querySelectorAll("button[data-day]").length, 7);
    const month = mount({ view: "month", picked: "2026-11-07" }).el;
    assert.equal(month.querySelectorAll(".ui-cal__day").length, 1);
    assert.equal(month.querySelector(".ui-cal__day--focus"), null);
  } finally { Platform.isMobile = false; }
});

test("CalendarPage: cached while hidden, refreshed on return; subscriptions end on close", async () => {
  const Calendar = (await import("#/pages/calendar/ui/index.vue")).default;
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  const { mount } = await import("@vue/test-utils");
  const shown = vue.ref(true);
  const st = vue.reactive({ ...state.readState(undefined), area: null, picked: null });
  const Root = { setup: () => () => vue.h(vue.KeepAlive, null, {
    default: () => shown.value ? vue.h(Calendar, { state: st }) : null,
  }) };
  const wrapper = mount(Root, { attachTo: document.body });
  const view = wrapper.findComponent(Tab).vm.$.provides.calendar;
  const first = view.ctx;
  shown.value = false; await vue.nextTick();
  setMaster("- [ ] hidden edit"); await vue.nextTick();
  assert.equal(view.ctx, first);
  shown.value = true; await vue.nextTick();
  assert.notEqual(view.ctx, first);
  const last = view.ctx;
  wrapper.unmount();
  setMaster(null); await vue.nextTick();
  assert.equal(view.ctx, last);
});

function countdown(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: Date.now() });
  t.after(cancelPendingTaskActions);
}

test("a day's task counts down in place, with time to cancel before it is written", async t => {
  countdown(t);
  const { el, ticked } = mount();
  const checkbox = box(el, "walk");
  checkbox.click();
  await vue.nextTick();
  assert.match(row(el, "walk").textContent, /5s.*Cancel/);
  assert.equal(checkbox.checked, true);
  assert.equal(checkbox.disabled, true);
  t.mock.timers.tick(1000);
  await vue.nextTick();
  assert.match(row(el, "walk").textContent, /4s/);
  row(el, "walk").querySelector(".ui-task-undo button").click();
  t.mock.timers.tick(5000);
  assert.equal(ticked.length, 0);
  await vue.nextTick();
  assert.equal(box(el, "walk"), checkbox);
  assert.equal(checkbox.checked, false);
  checkbox.click();
  t.mock.timers.tick(4999);
  assert.equal(ticked.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(ticked.map(t => t.text), ["walk"]);
});

test("unloading the plugin cancels writes still counting down", async t => {
  countdown(t);
  const { el, ticked } = mount();
  box(el, "walk").click();
  cancelPendingTaskActions();
  t.mock.timers.tick(5000);
  assert.equal(ticked.length, 0);
});

test("a completed task stays in its day until the outgoing row finishes collapsing", async t => {
  const { mount: mountVue } = await import("@vue/test-utils");
  const DayTaskList = (await import("#/pages/calendar/ui/DayTaskList.vue")).default;
  const shown = vue.ref(["walk", "write"]);
  const list = mountVue(DayTaskList, {
    attachTo: document.body,
    global: { stubs: { "transition-group": false } },
    slots: { default: () => shown.value.map(text => vue.h("div", { key: text }, text)) },
  });
  t.after(() => list.unmount());
  const [leaving, adjacent] = list.findAll("div").map(item => item.element);
  const { promise, resolve } = Promise.withResolvers();
  let duration;

  leaving.dataset.completedAt = String(Date.now());
  leaving.animate = (frames, options) => {
    assert.equal(frames.at(-1).height, "0px");
    duration = options.duration;
    return { finished: promise };
  };
  shown.value = ["write"];
  await vue.nextTick();
  assert.equal(duration, 350);
  assert.equal(leaving.isConnected, true);
  assert.equal(leaving.inert, true);
  resolve();
  await promise;
  assert.equal(leaving.isConnected, false);
  assert.equal(list.get("div").element, adjacent);
});

test("desktop and phone use the header to count repeats below the day's timed groups", async t => {
  for (const phone of [false, true]) await t.test(phone ? "phone" : "desktop", async () => {
    Platform.isMobile = phone;
    try {
      const { el, st } = mount({}, {}, { poolLines: [], tasks: [
        ...TASKS(), task(" ", "#time/morning tea [due:: 2026-11-04]"),
      ] });
      const today = el.querySelector(".ui-cal__day--today");
      const morning = today.querySelector("[aria-label='Morning']");
      const button = el.querySelector("[aria-label='show repeating tasks']");
      assert.match(morning.textContent, /stretch/);
      assert.match(morning.textContent, /tea/);
      button.click();
      await vue.nextTick();
      assert.equal(st.showRepeats, false);
      assert.match(morning.textContent, /tea/);
      assert.equal(today.querySelector(".ui-cal__day-body").lastElementChild.textContent.trim(), "🔁1");
      button.click();
      await vue.nextTick();
      assert.match(morning.textContent, /stretch/);
    } finally { Platform.isMobile = false; }
  });
});

test("hiding explicit skips keeps overdue tasks and the planned count in week and month", async () => {
  const day = "2026-11-03";
  const source = { poolLines: [], tasks: [
    task("-", `#area/body skipped [due:: ${day}] [cancelled:: ${day}]`),
    task(" ", `#area/body still open [due:: ${day}]`),
  ] };
  for (const phone of [false, true]) {
    Platform.isMobile = phone;
    try {
      for (const mode of ["week", "month"]) {
        const { el } = mount({ view: mode, picked: day }, {}, source);
        const card = el.querySelector(".ui-cal__task--skipped").closest(".ui-cal__day, .ui-cal__cell");
        const button = el.querySelector('[aria-label="Show skipped tasks"]');
        const load = card.querySelector(".ui-cal__load")?.textContent;
        button.click();
        await vue.nextTick();
        const badge = card.querySelector('.ui-cal__marks [aria-label^="Skipped: 1"]');
        assert.ok(badge.querySelector("svg"));
        assert.match(badge.textContent, /1$/);
        assert.ok(card.querySelector(".ui-cal__task--overdue"));
        assert.equal(card.querySelector(".ui-cal__task--skipped"), null);
        assert.equal(card.querySelector(".ui-cal__load")?.textContent, load);
        button.click();
        await vue.nextTick();
        assert.ok(card.querySelector(".ui-cal__task--skipped"));
      }
    } finally { Platform.isMobile = false; }
  }
});

test("the panel's tab redraws only the panel: the header's elements stay the same ones", async () => {
  const { el, st } = mount();
  const top = el.querySelector(".ui-cal__top"), day = el.querySelector(".ui-cal__day");
  st.recurrence = "regular";
  await vue.nextTick();
  assert.equal(el.querySelector(".ui-cal__top"), top);
  assert.equal(el.querySelector(".ui-cal__day"), day);
  assert.match(el.querySelector("[data-part=panel] .ui-tabs__tab--on").textContent, /^Tasks · 2$/);
  assert.match(el.querySelector(".ui-cal__backlog-grid").textContent, /stretch/);
});

test("the area filter: a piece of the balance bar picks its area, again: all", async () => {
  const { el, st } = mount();
  el.querySelector(".ui-cal__area").click();
  assert.equal(st.area, "body");
  el.querySelector(".ui-cal__area").click();
  assert.equal(st.area, null);
});

// drag and drop, swipes: the events as the browser sends them (dragstart on a row, dragover / drop
// on a zone, touches on a row)
const fire = (el, type, init = {}) =>
  el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), init));
const row = (el, text) => [...el.querySelectorAll(".ui-cal__task--open")].find(r => r.textContent.includes(text));
const card = (el, text) => [...el.querySelectorAll(".ui-task-card")].find(r => r.textContent.includes(text));
const cancelButton = el => [...el.querySelectorAll("button")].find(b => b.textContent.trim() === "Cancel");
test("in the desktop month, a task keeps the month open and a hidden-task count opens its week", () => {
  const { el, st } = mount({ view: "month", showRepeats: false });
  const cell = el.querySelector(`[data-day="${TODAY}"]`);
  row(cell, "walk").querySelector(".ui-task__name").click();
  assert.equal(st.view, "month");
  cell.querySelector(".ui-cal__marks span").click();
  assert.equal(st.view, "week");
});

test("«Move» selects a day from its date or workload and returns to the week", async () => {
  const { el, st, placed } = mount();
  for (const [day, selector, done] of [[TODAY, ".ui-cal__num", false], ["2026-11-03", ".ui-cal__load", true]]) {
    await chooseMove(row(el, "walk"));
    assert.equal(st.view, "month");
    assert.ok(row(el, "walk"));
    el.querySelector(`[data-day="${day}"] ${selector}`).click();
    await vue.nextTick();
    assert.deepEqual(placed.at(-1), ["walk", day, done]);
    assert.equal(st.view, "week");
  }
  await chooseMove(row(el, "walk"));
  const cancel = cancelButton(el);
  assert.equal(document.activeElement, cancel);
  cancel.click();
  await vue.nextTick();
  assert.equal(st.view, "week");
  assert.equal(st.date, null);
  assert.equal(placed.length, 2);
});

test("picking: 📅 on today and later, ✓ on earlier dates; the date field opens that month", async t => {
  const { el, placed, st, view } = mount();
  const rect = HTMLElement.prototype.getBoundingClientRect;
  t.mock.method(HTMLElement.prototype, "getBoundingClientRect", function () {
    return this.dataset.day === view.ctx.days[0] ? { bottom: 900 } : rect.call(this);
  });
  const scroll = t.mock.method(HTMLElement.prototype, "scrollIntoView", () => {});
  el.scrollTop = 600;
  await chooseMove(card(el, "plan trip"));
  assert.equal(el.scrollTop, 0);
  assert.equal(scroll.mock.calls.at(-1).this, el.querySelector(".ui-cal__pick"));
  const dates = [...el.querySelectorAll("[data-part=grid] [data-day]")];
  assert.ok(dates.length >= 7);
  for (const cell of dates) {
    const d = cell.dataset.day;
    assert.equal(!!button(cell, `Schedule · ${calendarDate(d)}`), d >= TODAY);
    assert.equal(!!button(cell, `Done · ${calendarDate(d)}`), d < TODAY);
  }
  const jump = el.querySelector('.ui-cal__pick input[type="date"]');
  jump.value = "2027-01-15";
  jump.dispatchEvent(new Event("change"));
  await vue.nextTick();
  assert.deepEqual([st.view, st.date], ["month", "2027-01-15"]);
  button(el, `Done · ${calendarDate("2026-11-03")}`).click();
  await vue.nextTick();
  assert.deepEqual(placed, [["plan trip", "2026-11-03", true]]);
  assert.deepEqual([st.view, st.date], ["week", null]);
});

test("in the month, picking returns to the month; each cell shows its load", async () => {
  const { el, placed, st, view } = mount({ view: "month" });
  for (const cell of el.querySelectorAll("[data-part=grid] [data-day]")) {
    const { done, total, stars } = view.ctx.model.dayLoad(cell.dataset.day);
    assert.equal(cell.querySelector(".ui-cal__load").textContent.trim(), `${done}/${total} · ★${stars}`);
  }
  await chooseMove(row(el, "walk"));
  for (const day of ["2026-11-03", TODAY, "2026-11-10"]) {
    const preview = el.querySelector(`[data-day="${day}"] .ui-cal__pick-preview`);
    assert.ok(preview.textContent.includes("walk"));
    assert.equal(!!preview.querySelector("s"), day < TODAY);
    assert.equal(!!preview.querySelector(".ui-done-mark"), day < TODAY);
  }
  el.querySelector('[data-day="2026-11-10"]').click();
  await vue.nextTick();
  assert.equal(st.view, "month");
  assert.deepEqual(placed, [["walk", "2026-11-10", false]]);
});

test("restoring chooses today or later; cancelling leaves the task in the archive", async () => {
  const { el, pick, st, placed } = mount();
  const restored = [];
  const start = () => pick.startRestore({ text: "archived walk" }, day => restored.push(day));
  start();
  await vue.nextTick();
  assert.match(el.querySelector(".ui-cal__pick").textContent, /[Rr]estore/);
  el.querySelector('[data-day="2026-11-03"] .ui-cal__num').click();
  assert.deepEqual(restored, []);
  assert.equal(st.view, "month");
  cancelButton(el).click();
  assert.deepEqual(restored, []);
  assert.equal(st.view, "week");
  start();
  await vue.nextTick();
  el.querySelector(`[data-day="${TODAY}"] .ui-cal__num`).click();
  assert.deepEqual(restored, [TODAY]);
  assert.deepEqual(placed, []);
  assert.equal(st.view, "week");
});

const settle = async () => { await new Promise(r => setTimeout(r)); await vue.nextTick(); };
test("week dragging uses other day cards from the grid and date sectors from the lower panel", async () => {
  const { el, placed } = mount();
  let preview;
  fire(row(el, "walk"), "dragstart", { dataTransfer: {
    setData() {}, setDragImage(image) { preview = image; },
  } });
  assert.equal(preview.parentNode, el.querySelector(".ui-cal"));
  assert.equal(preview.textContent, "walk");
  assert.equal(preview.querySelector("img").getAttribute("src"), "Assets/leaf.webp");
  await settle();
  assert.equal(preview.isConnected, false);
  const cards = [...el.querySelectorAll(".ui-cal__week .ui-cal__day")];
  assert.equal(cards.length, 7);
  assert.equal(cards[2].querySelector(".ui-cal__zone"), null); // same-day row reorder is reachable
  const tomorrow = cards[3].querySelector(".ui-cal__zone--plan");
  fire(tomorrow, "dragover");
  fire(tomorrow, "drop");
  await settle();
  assert.deepEqual(placed, [["walk", "2026-11-05", false]]);
  fire(row(el, "walk"), "dragstart");
  await settle();
  fire(cards[1].querySelector(".ui-cal__zone--done"), "drop");
  assert.deepEqual(placed.at(-1), ["walk", "2026-11-03", true]);
  fire(card(el, "plan trip"), "dragstart");
  await settle();
  const days = el.querySelectorAll(".ui-day-fan [data-day]");
  assert.equal(days.length, 7);
  for (const d of days) {
    assert.equal(d.querySelectorAll("path").length, 1);
    assert.equal(d.querySelector("foreignObject").textContent.trim(), d.dataset.day < TODAY ? "✓" : "📅");
  }
  const done = el.querySelector('.ui-day-fan [data-day="2026-11-03"] .ui-day-fan__done');
  fire(done, "dragover");
  fire(done, "drop");
  assert.deepEqual(placed.at(-1), ["plan trip", "2026-11-03", true]);
});

test("desktop Missed offers the seven week sectors and the regular month targets", async () => {
  const late = task(" ", "late chore [due:: 2026-11-02]");
  for (const mode of ["week", "month"]) {
    const { el, placed } = mount({ view: mode }, {}, { tasks: [late], poolLines: [] });
    await expandGroup(el, ".ui-missed > .ui-foldable-panel__head button");
    fire(el.querySelector('.ui-missed__row[draggable="true"]'), "dragstart");
    await settle();
    const week = mode === "week", day = week ? "2026-11-03" : "2026-11-05";
    assert.equal(el.querySelectorAll(".ui-day-fan__sector").length, week ? 7 : 0);
    const target = week ? ".ui-day-fan__done" : ".ui-cal__zone--plan";
    fire(el.querySelector(`[data-day="${day}"] ${target}`), "drop");
    assert.deepEqual(placed, [["late chore", day, week]]);
  }
});

test("dragged in the month, a task shows each day's zones and moves to the chosen day", async () => {
  const { el, placed } = mount({ view: "month" });
  fire(row(el, "walk"), "dragstart");
  await settle();
  assert.equal(el.querySelector(".ui-day-fan"), null);
  for (const cell of el.querySelectorAll("[data-part=grid] [data-day]")) {
    const d = cell.dataset.day;
    assert.equal(!!cell.querySelector(".ui-cal__zone--plan"), d >= TODAY);
    assert.equal(!!cell.querySelector(".ui-cal__zone--done"), d < TODAY);
  }
  const plan = el.querySelector('[data-day="2026-11-10"] .ui-cal__zone--plan');
  fire(plan, "dragover");
  fire(plan, "drop");
  await vue.nextTick();
  assert.deepEqual(placed, [["walk", "2026-11-10", false]]);
});

test("dropped onto another open task of its day and group: before or after it, by the half it's over", async () => {
  const { el, moved } = mount();
  const walk = row(el, "walk"), write = row(el, "write"), stretch = row(el, "stretch");
  fire(walk, "dragstart");
  await settle();
  fire(write, "dragover", { clientY: 1 });   // the rect is 0×0 here: 1 is below its middle
  await vue.nextTick();
  assert.ok(write.classList.contains("ui-cal__task--drop-after"));
  fire(write, "dragover", { clientY: -1 });
  await vue.nextTick();
  assert.ok(write.classList.contains("ui-cal__task--drop-before"));
  fire(write, "drop", { clientY: -1 });
  await vue.nextTick();
  assert.deepEqual(moved, [["walk", "write", false, TODAY, "any"]]);
  assert.ok(!write.classList.contains("ui-cal__task--drop-before"));
  fire(walk, "dragstart");
  await settle();
  fire(stretch, "dragover", { clientY: 1 });
  await vue.nextTick();
  assert.ok(stretch.classList.contains("ui-cal__task--drop-after"));
  fire(stretch, "drop", { clientY: 1 });
  assert.deepEqual(moved.at(-1), ["walk", "stretch", true, TODAY, "morning"]);
});

test("week row drag offers all four times and can move into an empty section", async () => {
  const { el, moved, placed } = mount();
  const walk = row(el, "walk");
  const day = walk.closest(".ui-cal__day");
  const times = () => [...day.querySelectorAll(".ui-cal__daytime")].map(g => g.dataset.time);

  fire(walk, "dragstart");
  await settle();
  assert.deepEqual(times(), ["morning", "day", "evening", "any"]);
  const target = day.querySelector('[data-time="day"]');

  fire(target, "dragover", { clientY: 100 });
  fire(target, "drop", { clientY: 100 });
  await settle();
  assert.deepEqual(moved, [["walk", undefined, false, TODAY, "day"]]);
  assert.deepEqual(placed, []);
  assert.deepEqual(times(), ["morning", "any"]);
});

const phone = t => {
  Platform.isMobile = true;
  t.after(() => { Platform.isMobile = false; });
};
const button = (root, label) => root.querySelector(`button[aria-label="${label}"]`);
async function expandGroup(root, selector) {
  const toggle = root.querySelector(selector);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  toggle.click();
  await vue.nextTick();
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  return toggle;
}
async function chooseMove(root) {
  const actions = await menu(root);
  const move = button(actions, "Move");
  if (!Platform.isMobile) assert.equal(document.activeElement, move);
  move.click();
  await vue.nextTick();
  await vue.nextTick();
}

async function menu(root) {
  button(root, "Task actions").click();
  await vue.nextTick();
  return Platform.isMobile ? root.closest("[data-v-app]").querySelector('[role="dialog"][aria-label="Task actions"]') : root;
}

test("phone: task text scrolls, the handle reorders roots, changes time or cancels", async t => {
  phone(t);
  const dated = text => task(" ", `${text} [due:: ${TODAY}]`);
  const tasks = [dated("#area/body First"), dated("#area/mind Hidden"),
    dated("#area/body Daily [repeat:: every day]"), dated("#area/body Last"),
    dated("#area/body #time/evening Evening")];
  const source = { tasks, poolLines: [] };
  const { el, moved, view } = mount({ showRepeats: false }, {}, { ...source, area: "body" });
  view.ctx.everything = new data.CalendarData({ ...source, catalog: fixtureCatalog(source), days: view.ctx.days, today: TODAY });
  const first = row(el, "First");
  const grip = first.querySelector(".ui-cal__grip");
  let captured;
  grip.setPointerCapture = id => { captured = id; };
  grip.hasPointerCapture = id => id === captured;
  grip.releasePointerCapture = () => { captured = null; };
  const pointer = { pointerId: 1, button: 0, isPrimary: true, clientX: 15 };
  const content = first.querySelector(".ui-task__content");

  fire(content, "pointerdown", { ...pointer, clientY: 260 });
  fire(content, "pointermove", { ...pointer, clientY: 120 });
  await vue.nextTick();
  assert.ok(!el.querySelector(".ui-cal__task--moving"));
  fire(content, "pointerup", { ...pointer, clientY: 120 });

  const drag = async (y, event = "pointerup") => {
    fire(grip.querySelector("circle"), "pointerdown", { ...pointer, clientY: 260 });
    fire(grip, "pointermove", { ...pointer, clientY: y });
    await vue.nextTick();
    const groups = [...el.querySelectorAll(".ui-cal__daytime")];
    assert.deepEqual(groups.map(g => g.dataset.time), ["morning", "day", "evening", "any"]);
    groups.forEach((g, i) => {
      g.getBoundingClientRect = () => ({ left: 0, right: 320, top: i * 80, bottom: i * 80 + 80 });
    });
    row(el, "Last").getBoundingClientRect = () => ({ top: 280, height: 40 });
    fire(grip, event, { ...pointer, clientY: y });
    await vue.nextTick();
  };
  await drag(305);
  await drag(120, "pointercancel");
  await drag(120);
  assert.deepEqual(moved, [
    ["First", "Last", true, TODAY, "any"],
    ["First", undefined, false, TODAY, "day"],
  ]);
});

test("phone: compare days without writing, then apply the visible day or cancel", async t => {
  phone(t);
  const { el, placed, st } = mount();
  for (const [chosen, label, done] of [
    ["2026-11-03", "Mark done on November 3", true],
    [TODAY, "Schedule for today", false],
    ["2026-11-06", "Schedule for November 6", false],
    [null, null, false],
  ]) {
    const previous = placed.length;
    await chooseMove(row(el, "walk"));
    const choose = async day => {
      button(el, `View tasks · ${calendarDate(day)}`).click();
      await vue.nextTick();
    };
    await choose("2026-11-03");
    const preview = () => el.querySelector(".ui-cal__day .ui-cal__pick-preview");
    assert.equal(preview().querySelector("s").textContent, "walk");
    await choose(TODAY);
    assert.ok(row(el.querySelector(".ui-cal__day"), "write"));
    assert.equal(preview().textContent.trim(), "walk");
    assert.equal(preview().querySelector("s"), null);
    if (chosen) {
      await choose(chosen);
      const apply = el.querySelector(".ui-cal__pick-actions button:last-child");
      assert.equal(apply.textContent.trim(), label);
      assert.equal(placed.length, previous);
      apply.click();
      assert.deepEqual(placed.at(-1), ["walk", chosen, done]);
    } else {
      cancelButton(el).click();
      assert.equal(placed.length, previous);
    }
    await vue.nextTick();
    assert.equal(st.view, "week");
    assert.equal(st.picked, null);
  }
});

test("phone week picks one day, counts its tasks and steps from the selected weekday", async t => {
  phone(t);
  const { el, st } = mount({ picked: "2026-11-01", date: "2026-10-31" });
  const days = el.querySelectorAll("button[data-day]");
  assert.equal(days.length, 7);
  assert.equal(el.querySelectorAll(".ui-cal__day").length, 1);
  days[5].click();
  await vue.nextTick();
  assert.equal(st.picked, "2026-10-31");
  assert.equal(days[5].getAttribute("aria-pressed"), "true");
  button(el, "next").click();
  assert.equal(st.picked, "2026-11-07");
  assert.equal(st.date, null); // today is in this week, Saturday is still selected
  const current = mount();
  assert.match(button(current.el, TODAY + " · 0 / 3").textContent, /0\/3/);
  button(current.el, "previous").click();
  assert.equal(current.st.picked, "2026-10-28");
});

test("phone: the first tap starts a separate cancellable action for each task", async t => {
  phone(t);
  countdown(t);
  const { el, ticked, unplanned } = mount({ taskList: "nodate" });
  button(row(el, "walk"), "complete task").click();
  const write = row(el, "write");
  const actions = await menu(write);
  button(actions, "Unschedule").click();
  await vue.nextTick();
  assert.match(write.querySelector(".ui-task-undo button").getAttribute("aria-label"), /Removing the date/);
  write.querySelector(".ui-task-undo button").click();
  t.mock.timers.tick(5000);
  assert.deepEqual(ticked.map(t => t.text), ["walk"]);
  assert.deepEqual(unplanned, []);
  await expandGroup(el, ".ui-cal__group");
  button(card(el, "plan trip"), "complete task").click();
  t.mock.timers.tick(5000);
  assert.deepEqual(ticked.map(t => t.text), ["walk", "plan trip"]);
  const disabled = mount({ taskList: "nodate" }, null);
  await expandGroup(disabled.el, ".ui-cal__group");
  const other = card(disabled.el, "plan trip");
  const otherActions = await menu(other);
  assert.ok(button(otherActions, "Archive"));
  assert.equal(button(other, "complete task"), null);
});

test("removing a date on desktop starts one five-second wait", async t => {
  countdown(t);
  const { el, unplanned } = mount();
  const walk = row(el, "walk");
  await menu(walk);
  button(walk, "Unschedule").click();
  await vue.nextTick();
  assert.match(walk.textContent, /5s.*Cancel/);
  assert.deepEqual(unplanned, []);
  t.mock.timers.tick(5000);
  assert.deepEqual(unplanned, ["walk"]);
});

test("a dated repeat can be paused from its day after the countdown on desktop and phone", async t => {
  for (const mobile of [false, true]) await t.test(mobile ? "phone" : "desktop", async sub => {
    countdown(sub);
    if (mobile) phone(sub);
    for (const mode of ["week", "month"]) {
      const { el, view } = mount({ view: mode, picked: TODAY, showRepeats: true });
      const paused = [];
      view.actions.pauseOrResume = task => paused.push(task.text);
      const stretch = row(el, "stretch");
      const actions = await menu(stretch);
      const pause = button(actions, "Pause the recurring task");

      pause.click();
      assert.deepEqual(paused, []);
      sub.mock.timers.tick(5000);
      assert.deepEqual(paused, ["stretch"]);
      await vue.nextTick();
      assert.equal(stretch.querySelector('[role="group"]'), null);
    }
  });
});

test("phone: recurring tasks have their pause, resume and archive actions under the matching status", async t => {
  countdown(t);
  phone(t);
  const { el, view, st } = mount({ recurrence: "regular" }, {}, { poolLines: [], tasks: [
    task(" ", "#area/body stretch [repeat:: every day] [due:: 2026-11-04]"),
    task(" ", "#area/body read [repeat:: every week]"),
  ] });
  const group = el.querySelector(".ui-cal__group");
  assert.match(group.textContent, /Body/);
  assert.equal(group.querySelector(".ui-foldable-panel__count").textContent, "1");
  assert.equal(group.getAttribute("aria-expanded"), "false");
  group.click();
  await vue.nextTick();
  const calls = [];
  view.actions.pauseOrResume = (task, withUndo) => calls.push([task.text, withUndo]);
  view.actions.archive = t => calls.push("archive " + t.text);
  view.actions.skip = t => calls.push("skip " + t.text);
  for (const name of ["stretch", "read"]) {
    st.taskStatus = name === "read" ? "paused" : "active";
    await vue.nextTick();
    const c = card(el, name);
    const actions = await menu(c);
    const pause = [...actions.querySelectorAll("button")].find(b => /^(pause|resume):/.test(b.getAttribute("aria-label")));
    pause.click();
    assert.deepEqual(calls.at(-1), [name, true]);
  }
  await vue.nextTick();
  const del = button(await menu(card(el, "read")), "Archive");
  del.click(); assert.equal(calls.length, 2);
  t.mock.timers.tick(5000); assert.equal(calls.at(-1), "archive read");
  await vue.nextTick();
  st.taskStatus = "active";
  await vue.nextTick();
});

test("phone: a pool task goes on a day from the calendar; Missed completes on the original date", async t => {
  countdown(t);
  phone(t);
  const { el, view, placed } = mount({ taskList: "pool" }, {}, {
    tasks: [task(" ", "late chore [due:: 2026-11-02]"), task(" ", "move chore [due:: 2026-11-01]")],
    poolLines: [fixtureItem({ id: 900, pool: true, rec: { name: "pool chore" }, path: "Pool.md" })],
  });
  const completed = [];
  view.actions.doneOnItsDay = t => completed.push([t.text, t.date]);
  const group = await expandGroup(el, ".ui-cal__group");
  assert.equal(group.querySelector(".ui-foldable-panel__count").textContent, "1");
  await chooseMove(card(el, "pool chore"));
  el.querySelector(`[data-day="${TODAY}"]`).click();
  await vue.nextTick();
  assert.deepEqual(placed, []);
  el.querySelector(".ui-cal__pick-actions button:last-child").click();
  await vue.nextTick();
  assert.deepEqual(placed, [["pool chore", TODAY, false]]);
  const header = await expandGroup(el, ".ui-missed > .ui-foldable-panel__head button");
  assert.equal(header.querySelector(".ui-foldable-panel__count").textContent, "2");
  const [late] = el.querySelectorAll(".ui-missed__row");
  const done = button(late, "done on November 2");
  done.click(); assert.deepEqual(completed, []);
  t.mock.timers.tick(5000); assert.deepEqual(completed, [["late chore", "2026-11-02"]]);
  await vue.nextTick();
});

test("desktop Missed starts folded and counts the same tasks it reveals", async t => {
  countdown(t);
  const { el, view } = mount({}, {}, {
    tasks: [task(" ", "late chore [due:: 2026-11-02]"), task(" ", "earlier [due:: 2026-11-01]")],
    poolLines: [],
  });
  const header = el.querySelector(".ui-missed > .ui-foldable-panel__head button");
  assert.equal(header.getAttribute("aria-expanded"), "false");
  assert.equal(header.querySelector(".ui-foldable-panel__count").textContent, "2");
  header.click();
  await vue.nextTick();
  const rows = el.querySelectorAll(".ui-missed__row");
  assert.equal(rows.length, 2);
  const completed = [];
  view.actions.doneOnItsDay = t => completed.push(t.text);
  button(rows[0], "done on November 2").click();
  await vue.nextTick();
  assert.match(rows[0].textContent, /5s.*Cancel/);
  t.mock.timers.tick(5000);
  assert.deepEqual(completed, ["late chore"]);
});

test("Projects tab: a GroupCard per project with open tasks (a Done one too), a stage title over them, finished tasks hidden", async () => {
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  setMaster([
    "- [ ] 1 [due:: 2026-11-10]", "- [x] 2 [completion:: 2026-11-01]", "- [ ] 3", "- [ ] 4",
  ].join("\n"));
  setTaskRecords({ 1: { name: "pick venue" }, 2: { name: "book flights" },
    3: { name: "pack bags" }, 4: { name: "old chore" } });
  projectStore.projects = new Map(Object.entries({
    trip: { name: "Trip", status: "active", stages: [{ name: "Plan", tasks: [1, 2] },
      { name: "Go", tasks: [3] }, { name: "Back", tasks: [2] }] },
    old: { name: "Old", status: "done", stages: [{ name: "All", tasks: [4] }] },
    fin: { name: "Fin", status: "done", stages: [{ name: "All", tasks: [2] }] },
  }));
  const { el, st } = mount({ tab: "projects" });
  const panel = el.querySelector(".ui-cal__backlog-grid");
  assert.deepEqual([...panel.querySelectorAll(".ui-cal__group")].map(g => g.textContent), ["Trip", "Old"]);
  assert.deepEqual([...panel.querySelectorAll(".ui-cal__stage")].map(g => g.textContent), ["Plan", "Go", "All"]);
  assert.match(panel.textContent, /pick venue/);
  assert.match(panel.textContent, /pack bags/);
  assert.match(panel.textContent, /old chore/);
  assert.doesNotMatch(panel.textContent, /book flights/);
  assert.match(el.querySelector("[data-part=panel] .ui-tabs__tab--on").textContent, /^Projects · 3$/);
  assert.equal(st.tab, "projects");
  projectStore.projects = new Map([...projectStore.projects].map(([key, p]) =>
    [key, { ...p, showInCalendar: key !== "trip" }]));
  await vue.nextTick();
  assert.doesNotMatch(panel.textContent, /pick venue/);
  assert.match(el.querySelector("[data-part=panel] .ui-tabs__tab--on").textContent, /^Projects · 1$/);
  const day = mount({ date: "2026-11-10" }, {}, { tasks: taskStore.occurrences, poolLines: [] });
  assert.match(day.el.querySelector(".ui-cal__task--open").textContent, /pick venue/);
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});

test("Projects tab: no projects at first, then one with an open task shows its stage", async () => {
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  projectStore.projects = new Map();
  const { el } = mount({ tab: "projects" });
  assert.equal(el.querySelector(".ui-cal__stage"), null);
  setMaster("- [ ] 1");
  setTaskRecords({ 1: { name: "pick venue" } });
  projectStore.projects = new Map(Object.entries({ trip: { name: "Trip", status: "active", stages: [{ name: "Plan", tasks: [1] }] } }));
  await vue.nextTick();
  assert.equal(el.querySelector(".ui-cal__stage").textContent, "Plan");
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});

test("Projects tab: two stages with one name both show", async () => {
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  setMaster("- [ ] 1\n- [ ] 2");
  setTaskRecords({ 1: { name: "one" }, 2: { name: "two" } });
  projectStore.projects = new Map(Object.entries({ x: { name: "X", status: "active", stages: [{ name: "S", tasks: [1] }, { name: "S", tasks: [2] }] } }));
  const { el } = mount({ tab: "projects" });
  assert.deepEqual([...el.querySelectorAll(".ui-cal__stage")].map(g => g.textContent), ["S", "S"]);
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});

test("desktop archive menu focuses Restore and sends the selected task to the delete confirmation", async t => {
  setTaskRecords({ 710: { name: "Body routine", area: "body", archived: true } });
  t.after(() => setTaskRecords({}));
  const { el, view } = mount({ taskStatus: "archived" });
  const calls = [];
  view.actions.removeForever = task => calls.push(task.id);
  const archived = card(el, "Body routine");
  const actions = await menu(archived);
  assert.equal(document.activeElement, button(actions, "Restore"));
  button(actions, "Delete forever").click();
  await vue.nextTick();
  assert.deepEqual(calls, [710]);
  assert.equal(document.activeElement, button(archived, "Task actions"));
});

test("the lower panel keeps its selections and counts across lists, including archived projects", async t => {
  phone(t);
  setTaskRecords({
    710: { name: "Body routine", area: "body", archived: true, recurrence_rule: "every week" },
    711: { name: "Box of games", area: "body", pool: true, archived: true },
    712: { name: "Hidden project job", area: "body", archived: true },
    713: { name: "Visible project job", area: "body", archived: true },
    714: { name: "Other sphere", area: "mind", archived: true, recurrence_rule: "every week" },
  });
  projectStore.projects = new Map([
    ["private", { name: "Hidden", showInCalendar: false, stages: [{ name: "First", tasks: [712] }] }],
    ["public", { name: "Visible", stages: [{ name: "Stage", tasks: [713] }] }],
  ]);
  t.after(() => { setTaskRecords({}); projectStore.projects = new Map(); });
  const { el, st, view } = mount({}, {}, {
    tasks: [], poolLines: [], inProject: new Set([712, 713]),
  });
  const panel = el.querySelector("[data-part=panel]");
  const pill = name => [...panel.querySelectorAll("button")].find(b => b.textContent.startsWith(name + " ·"));
  const change = async (label, value) => {
    const select = [...panel.querySelectorAll("label")].find(l => l.textContent.startsWith(label)).querySelector("select");
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await vue.nextTick();
  };
  const toggle = () => pill("Filters");
  assert.equal(toggle().getAttribute("aria-expanded"), "false");
  toggle().click(); await vue.nextTick();
  await change("Status", "archived");
  await change("Area", "body");
  await change("Recurrence", "regular");
  toggle().click(); await vue.nextTick();
  assert.match(toggle().textContent, /Archived · Recurring · 🌺 Body/);
  assert.equal(pill("All tasks").textContent, "All tasks · 1");
  assert.equal(pill("No date").textContent, "No date · 1");
  for (const name of ["Ahead", "Pool"]) {
    pill(name).click(); await vue.nextTick();
    assert.match(panel.querySelector(".ui-empty").textContent, /No tasks/);
    assert.deepEqual([st.taskStatus, st.recurrence, st.taskArea], ["archived", "regular", "body"]);
  }
  const calls = [];
  view.actions.restore = (task, pick) => calls.push([task.id, typeof pick.startRestore]);
  pill("All tasks").click(); await vue.nextTick();
  await expandGroup(el, ".ui-cal__group");
  const rows = panel.querySelectorAll(".ui-task-card");
  assert.equal(rows.length, 1);
  assert.match(rows[0].textContent, /Body routine/);
  const drawer = await menu(rows[0]);
  assert.deepEqual([...drawer.querySelectorAll("small")].map(b => b.textContent), ["Restore", "Delete forever"]);
  button(drawer, "Restore").click();
  await vue.nextTick();
  assert.deepEqual(calls, [[710, "function"]]);

  toggle().click(); await vue.nextTick();
  await change("Recurrence", "once");
  pill("Pool").click(); await vue.nextTick();
  assert.match(panel.querySelector(".ui-cal__backlog-grid").textContent, /Box of games/);
  assert.equal(pill("No date").textContent, "No date · 0");
  pill("Projects").click(); await vue.nextTick();
  assert.equal(pill("Projects").textContent, "Projects · 1");
  const project = panel.querySelector(".ui-cal__backlog-grid");
  assert.match(project.textContent, /Visible.*Stage.*Visible project job/);
  button(await menu(project), "Restore").click();
  await vue.nextTick();
  assert.deepEqual(calls.at(-1), [713, "function"]);
  pill("Tasks").click(); await vue.nextTick();
  assert.equal(pill("Pool").getAttribute("aria-pressed"), "true");
});
