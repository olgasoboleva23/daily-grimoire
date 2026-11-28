import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { calendarTaskInfo } from "#/pages/calendar/lib/calendar.js";
import { CalendarAreaGrouping } from "#/pages/calendar/model/calendarAreaGrouping.js";
import { Task } from "#/entities/task/index.js";
import { projectStore } from "#/entities/project/index.js";
import { Platform } from "obsidian";
import { test, before, mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setApp } from "#/shared/host/index.js";
import { idTask } from "./stubs/idTask.mjs";

// The calendar page on Vue: a tick's 2 s, the folds, the panel's tab
const require = createRequire(import.meta.url);
const TODAY = "2026-11-04";   // a Wednesday
let vue, Tab, data, actions, state, useLater, dragState, Component;
before(async () => {
  window.moment = require("moment");
  window.AudioContext = class { decodeAudioData() { return Promise.resolve(null); } };
  HTMLElement.prototype.isShown = () => true;
  setApp({
    metadataCache: { getFirstLinkpathDest: n => ({ path: n }), on: () => ({}) },
    vault: { getResourcePath: f => f.path, on: () => ({}), adapter: { readBinary: async () => null } },
    workspace: { on: () => ({}), requestSaveLayout() {} },
    loadLocalStorage: () => null, saveLocalStorage() {}, commands: { executeCommandById() {} },
  });
  vue = await import("vue");
  Tab = (await import("#/pages/calendar/ui/CalendarTab/index.vue")).default;
  data = await import("#/pages/calendar/model/calendarData.js");
  actions = await import("#/pages/calendar/ui/actions.js");
  state = await import("#/pages/calendar/lib/tabState.js");
  ({ useLater } = await import("#/shared/lib/use.js"));
  ({ dragState } = await import("#/pages/calendar/ui/drag.js"));
  ({ Component } = await import("obsidian"));
});

let n = 0;
// the store's tasks, from a readable spec (idTask)
const task = (status, spec) => Task.of({ status, ...idTask(spec), path: "00 System/Data/Tasks/Master.md", line: n++ });
const TASKS = () => { n = 0; return [
  task(" ", "#area/body walk [due:: 2026-11-04]"),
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
    shown: { open: true, ghost: true, done: st.showDone }, everything: null, TASKS: tasksApi, infos: new Map(),
    model: new data.CalendarData({ ...source, days, today: TODAY }),
    settingsStore: { areas: [{ key: "body", label: "🌺 Body", icon: "🌺", color: "#e8609a" }], areaIcons: {}, areaMap: {}, areaColors: {} },
  });
  ctx.areas = new CalendarAreaGrouping(ctx.settingsStore);
  ctx.actions = { ...actions.makeActions(ctx), tick: t => ticked.push(t),
    place: (t, day, done) => placed.push([t.text, day, done]), unplan: t => unplanned.push(t.text),
    reorder: (t, to, after) => moved.push([t.text, to.text, after]) };
  const tab = new Component();   // the tab: owns the ticks waiting their 2 s

  tab.load();
  const view = { state: st, ctx, actions: ctx.actions, waits: useLater(tab), drag: dragState(), info: t => calendarTaskInfo(t, ctx, { metadataCache:
    { getFirstLinkpathDest: () => null }, vault: {} }), task: k => Task.findBySourceKey(k, ctx.model.all) };
  const el = document.body.appendChild(document.createElement("div"));
  createApp(Tab).provide("calendar", view).mount(el);
  return { el, st, ticked, placed, moved, unplanned, tab, view };
}
const box = (el, text) => [...el.querySelectorAll(".ui-cal__task--open")].find(r => r.textContent.includes(text))
  .querySelector("input");

test("CalendarPage: cached while hidden, refreshed on return; subscriptions end on close", async () => {
  const Calendar = (await import("#/pages/calendar/ui/index.vue")).default;
  const { taskStore } = await import("#/entities/task/index.js");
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

test("a tick is written 2 s later; unticked in time, nothing", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });   // happy-dom's window is globalThis: its timers too
  try {
    const { el, ticked } = mount();
    const walk = box(el, "walk");
    walk.checked = true; walk.dispatchEvent(new Event("change"));
    await vue.nextTick();
    assert.ok(walk.closest(".ui-cal__task").classList.contains("ui-cal__task--ticking"));
    mock.timers.tick(1999);
    assert.equal(ticked.length, 0);
    mock.timers.tick(1);
    assert.deepEqual(ticked.map(t => t.text), ["walk"]);
    const stretch = el.querySelector(".ui-cal__routine-list .ui-cal__task--open input");
    stretch.checked = true; stretch.dispatchEvent(new Event("change"));
    mock.timers.tick(1500);
    stretch.checked = false; stretch.dispatchEvent(new Event("change"));
    mock.timers.tick(3000);
    assert.equal(ticked.length, 1);
  } finally { mock.timers.reset(); }
});

test("a tick waiting its 2 s outlives the row, not the tab: closed meanwhile, nothing is written", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { el, ticked, tab } = mount();
    const walk = box(el, "walk");

    walk.checked = true; walk.dispatchEvent(new Event("change"));
    tab.unload();   // the tab closed (or the plugin off) within the 2 s
    mock.timers.tick(3000);
    assert.equal(ticked.length, 0);
  } finally { mock.timers.reset(); }
});

test("the unfolded days are the day's: a click on a new day starts from none", async () => {
  const { el, st } = mount({ unfolded: ["2026-11-03"], unfoldedDay: "2026-11-03" });   // yesterday's
  el.querySelector(".ui-cal__routine-pill span").click();
  await vue.nextTick();
  assert.deepEqual(st.unfolded, [TODAY]);
  assert.equal(st.unfoldedDay, TODAY);
});

test("a day's 🔁 box folds and unfolds by its edge (into the state), not by a task in it", async () => {
  const { el, st } = mount();
  const routine = el.querySelector(".ui-cal__routine");
  routine.querySelector(".ui-cal__routine-pill span").click();
  await vue.nextTick();
  assert.deepEqual(st.unfolded, [TODAY]);
  assert.ok(routine.classList.contains("ui-cal__routine--open"));
  routine.querySelector(".ui-cal__routine-list .ui-cal__task").click();
  assert.deepEqual(st.unfolded, [TODAY]);   // a task: no fold
  routine.querySelector(".ui-cal__routine-time").click();
  await vue.nextTick();
  assert.deepEqual(st.unfolded, []);
});

test("the panel's tab redraws only the panel: the header's elements stay the same ones", async () => {
  const { el, st } = mount();
  const top = el.querySelector(".ui-cal__top"), day = el.querySelector(".ui-cal__day");
  st.tab = "regulars";
  await vue.nextTick();
  assert.equal(el.querySelector(".ui-cal__top"), top);
  assert.equal(el.querySelector(".ui-cal__day"), day);
  assert.match(el.querySelector(".ui-tabs__tab--on").textContent, /^Regulars/);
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
const touch = (el, type, x, y) => fire(el, type, { touches: [{ clientX: x, clientY: y }] });
const swipe = (el, dx) => {
  touch(el, "touchstart", 100, 100);
  touch(el, "touchmove", 100 + dx / 2, 100);
  touch(el, "touchmove", 100 + dx, 100);
  fire(el, "touchend");
};

test("a row dragged onto a day's 📅 zone is planned there, onto a past day's ✓ zone: done that day, onto the panel: no date", async () => {
  const { el, placed } = mount();
  const walk = row(el, "walk"), days = [...el.querySelectorAll(".ui-cal__day")];
  fire(walk, "dragstart");
  await new Promise(r => setTimeout(r));   // the zones show a tick later (drag.js)
  assert.ok(el.querySelector(".ui-cal").classList.contains("ui-cal--dragging"));
  assert.ok(days[2].classList.contains("ui-cal__day--source"));   // its own day
  const plan = days[3].querySelector(".ui-cal__zone--plan");
  fire(plan, "dragover");
  await vue.nextTick();
  assert.ok(plan.classList.contains("ui-cal__zone--over"));
  fire(plan, "drop");
  await vue.nextTick();
  assert.deepEqual(placed, [["walk", "2026-11-05", false]]);
  assert.ok(!plan.classList.contains("ui-cal__zone--over"));
  fire(walk, "dragend");
  await vue.nextTick();
  assert.ok(!el.querySelector(".ui-cal--dragging"));
  assert.ok(!days[2].classList.contains("ui-cal__day--source"));
  fire(walk, "dragstart");
  fire(days[1].querySelector(".ui-cal__zone--done"), "drop");
  fire(walk, "dragend");
  fire(walk, "dragstart");
  fire(el.querySelector(".ui-cal__backlog"), "drop");
  assert.deepEqual(placed.slice(1), [["walk", "2026-11-03", true], ["walk", null, false]]);
});

test("dropped onto another open task of its day and group: before or after it, by the half it's over", async () => {
  const { el, moved } = mount();
  const walk = row(el, "walk"), write = row(el, "write"), stretch = row(el, "stretch");
  fire(walk, "dragstart");
  fire(write, "dragover", { clientY: 1 });   // the rect is 0×0 here: 1 is below its middle
  await vue.nextTick();
  assert.ok(write.classList.contains("ui-cal__task--drop-after"));
  fire(write, "dragover", { clientY: -1 });
  await vue.nextTick();
  assert.ok(write.classList.contains("ui-cal__task--drop-before"));
  fire(write, "drop", { clientY: -1 });
  await vue.nextTick();
  assert.deepEqual(moved, [["walk", "write", false]]);
  assert.ok(!write.classList.contains("ui-cal__task--drop-before"));
  fire(walk, "dragstart");
  fire(stretch, "dragover", { clientY: 1 });   // a 🔁 row: not its group
  await vue.nextTick();
  assert.ok(!stretch.classList.contains("ui-cal__task--drop-after"));
});

const phone = t => {
  Platform.isMobile = true;
  t.after(() => { Platform.isMobile = false; });
};
const button = (root, label) => root.querySelector(`button[aria-label="${label}"]`);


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

test("phone: left swipes of either length reveal actions, a right swipe closes them", async () => {
  document.body.classList.add("is-mobile");
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const { el, ticked, unplanned, view } = mount();
    const walk = row(el, "walk");
    swipe(walk, -60);
    await vue.nextTick();
    assert.equal(walk.dataset.swipe, "open");
    assert.equal(walk.getAttribute("draggable"), null);
    assert.equal(fire(walk, "dragstart"), false);
    assert.equal(ticked.length, 0);
    assert.equal(unplanned.length, 0);
    assert.ok(walk.querySelector('[aria-label="remove date"]'));
    touch(walk, "touchstart", 240, 100);
    touch(walk, "touchmove", 60, 100);
    await vue.nextTick();
    assert.equal(walk.dataset.swipe, "open");
    touch(walk, "touchmove", 180, 100);
    fire(walk, "touchend");
    await vue.nextTick();
    assert.equal(walk.dataset.swipe, "open");
    assert.equal(walk.querySelector("input").checked, false);
    // The strip covers the row; a right swipe starting on any button closes it without a click.
    swipe(walk.querySelector('[aria-label="remove date"]'), 60);
    await vue.nextTick();
    assert.equal(walk.dataset.swipe, undefined);
    assert.equal(walk.getAttribute("draggable"), "true");
    assert.equal(unplanned.length, 0);
    swipe(walk, -180);
    await vue.nextTick();
    const primary = walk.querySelector(".ui-task__primary");
    touch(primary, "touchstart", 0, 0);
    mock.timers.tick(1499);
    fire(primary, "touchend");
    mock.timers.tick(1500);
    assert.deepEqual(ticked, []);
    touch(primary, "touchstart", 0, 0);
    mock.timers.tick(1500);
    fire(primary, "touchend");
    assert.deepEqual(ticked.map(t => t.text), ["walk"]);
    swipe(card(el, "plan trip"), -180);
    await vue.nextTick();
    card(el, "plan trip").querySelector(".ui-task__primary").click();
    await vue.nextTick();
    assert.deepEqual(ticked.map(t => t.text), ["walk", "plan trip"]);
    assert.equal(card(el, "plan trip"), undefined);
    const write = row(el, "write");
    swipe(write, -60);
    await vue.nextTick();
    const move = write.querySelector('[aria-label="remove date"]');
    touch(move, "touchstart", 0, 0);
    assert.equal(write.getAttribute("draggable"), null);
    assert.equal(fire(write, "dragstart"), false);
    assert.equal(view.drag.task, null);
    touch(move, "touchmove", 60, 0);
    assert.equal(move.closest(".ui-task__actions").hasAttribute("data-holding"), false);
    assert.equal(write.getAttribute("draggable"), null);
    mock.timers.tick(1500);
    fire(move, "touchend");
    assert.deepEqual(unplanned, []);
    await vue.nextTick();
    assert.equal(write.getAttribute("draggable"), "true");
    touch(move, "touchstart", 0, 0);
    mock.timers.tick(1500);
    fire(move, "touchend");
    assert.deepEqual(unplanned, ["write"]);
    const removed = [];
    view.actions.remove = t => removed.push(t.text);
    const stretch = row(el, "stretch");
    swipe(stretch, -60);
    await vue.nextTick();
    const del = stretch.querySelector('[aria-label="delete task"]');
    touch(del, "touchstart", 0, 0);
    mock.timers.tick(3000);
    fire(del, "touchend");
    assert.deepEqual(removed, ["stretch"]);
  } finally { mock.timers.reset(); document.body.classList.remove("is-mobile"); }
});

test("phone: cancellation restores open actions; vertical scrolling and a drag never complete a task", async () => {
  document.body.classList.add("is-mobile");
  try {
    const { el, ticked } = mount();
    const plan = card(el, "plan trip");
    for (const opened of [false, true]) {
      if (opened) swipe(plan, -60);
      touch(plan, "touchstart", 240, 100);
      touch(plan, "touchmove", 40, 100);
      fire(plan, "touchcancel");
      await vue.nextTick();
      assert.equal(plan.dataset.swipe, opened ? "open" : undefined);
      assert.equal(ticked.length, 0);
    }
    swipe(plan, 60);
    touch(plan, "touchstart", 240, 100);
    touch(plan, "touchmove", 230, 140);
    touch(plan, "touchmove", 40, 150);
    fire(plan, "touchend");
    await vue.nextTick();
    assert.equal(plan.dataset.swipe, undefined);
    touch(plan, "touchstart", 240, 100);
    fire(plan, "dragstart");
    touch(plan, "touchmove", 40, 100);
    fire(plan, "touchend");
    fire(plan, "dragend");
    assert.equal(ticked.length, 0);
  } finally { document.body.classList.remove("is-mobile"); }
});

test("phone: primary button completes a card; without Tasks, swiping cannot complete it", async () => {
  document.body.classList.add("is-mobile");
  try {
    const { el, ticked } = mount();
    const plan = card(el, "plan trip");
    swipe(plan, -60);
    await vue.nextTick();
    plan.querySelector('[aria-label="complete task"]').click();
    assert.equal(ticked.length, 1);
    const disabled = mount({}, null);
    swipe(card(disabled.el, "plan trip"), -180);
    assert.equal(disabled.ticked.length, 0);
  } finally { document.body.classList.remove("is-mobile"); }
});

test("phone: pool actions add an open copy today; Missed actions complete on the task's own day", async () => {
  document.body.classList.add("is-mobile");
  try {
    const { el, view, ticked } = mount({ tab: "pool" }, {}, {
      tasks: [task(" ", "late chore [due:: 2026-11-02]")],
      poolLines: [Task.of({ id: "t900", pool: true, rec: { name: "pool chore" }, path: "Pool.md" })],
    });
    const added = [], completed = [], today = [];
    view.actions.fromPool = (t, day, done) => added.push([t.text, day, done]);
    view.actions.doneOnItsDay = t => completed.push([t.text, t.date]);
    view.actions.toToday = t => today.push(t.text);
    const pool = card(el, "pool chore");
    swipe(pool, -60);
    await vue.nextTick();
    assert.equal(pool.dataset.swipe, "open");
    assert.equal(pool.querySelectorAll('[aria-label="add to today"]').length, 1);
    swipe(pool, -180);
    assert.deepEqual(added, []);
    pool.querySelector(".ui-task__primary").click();
    assert.deepEqual(added, [["pool chore", TODAY, false]]);
    await vue.nextTick();
    const picker = pool.querySelector('input[type="date"]');
    picker.value = "2026-11-05";
    picker.dispatchEvent(new Event("change"));
    await vue.nextTick();
    assert.deepEqual(added.at(-1), ["pool chore", "2026-11-05", false]);
    assert.equal(ticked.length, 0);
    const missed = el.querySelector(".ui-missed__row");
    swipe(missed, -60);
    await vue.nextTick();
    assert.equal(missed.dataset.swipe, "open");
    assert.ok(missed.querySelector('[aria-label="move to today"]'));
    swipe(missed, -180);
    assert.deepEqual(completed, []);
    missed.querySelector(".ui-task__primary").click();
    assert.deepEqual(completed, [["late chore", "2026-11-02"]]);
    assert.deepEqual(today, []);
  } finally { document.body.classList.remove("is-mobile"); }
});

test("Projects tab: a GroupCard per project with open tasks (a Done one too), a stage title over them, finished tasks hidden", async () => {
  const { taskStore } = await import("#/entities/task/index.js");
  setMaster([
    "- [ ] t1 [due:: 2026-11-10]", "- [x] t2 [completion:: 2026-11-01]", "- [ ] t3", "- [ ] t4",
  ].join("\n"));
  setTaskRecords({ t1: { name: "pick venue" }, t2: { name: "book flights" },
    t3: { name: "pack bags" }, t4: { name: "old chore" } });
  projectStore.projects = new Map(Object.entries({
    trip: { name: "Trip", status: "active", stages: [{ name: "Plan", tasks: ["t1", "t2"] },
      { name: "Go", tasks: ["t3"] }, { name: "Back", tasks: ["t2"] }] },
    old: { name: "Old", status: "done", stages: [{ name: "All", tasks: ["t4"] }] },
    fin: { name: "Fin", status: "done", stages: [{ name: "All", tasks: ["t2"] }] },
  }));
  const { el, st } = mount({ tab: "projects" });
  const panel = el.querySelector(".ui-cal__backlog-grid");
  assert.deepEqual([...panel.querySelectorAll(".ui-cal__group")].map(g => g.textContent), ["Trip", "Old"]);
  assert.deepEqual([...panel.querySelectorAll(".ui-cal__stage")].map(g => g.textContent), ["Plan", "Go", "All"]);
  assert.match(panel.textContent, /pick venue/);
  assert.match(panel.textContent, /pack bags/);
  assert.match(panel.textContent, /old chore/);
  assert.doesNotMatch(panel.textContent, /book flights/);
  assert.match(el.querySelector(".ui-tabs__tab--on").textContent, /^Projects · 3$/);
  assert.equal(st.tab, "projects");
  projectStore.projects = new Map([...projectStore.projects].map(([key, p]) =>
    [key, { ...p, showInCalendar: key !== "trip" }]));
  await vue.nextTick();
  assert.doesNotMatch(panel.textContent, /pick venue/);
  assert.match(el.querySelector(".ui-tabs__tab--on").textContent, /^Projects · 1$/);
  const day = mount({ date: "2026-11-10" }, {}, { tasks: taskStore.tasks, poolLines: [] });
  assert.match(day.el.querySelector(".ui-cal__task--open").textContent, /pick venue/);
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});

test("Projects tab: no projects at first, then one with an open task shows its stage", async () => {
  const { taskStore } = await import("#/entities/task/index.js");
  projectStore.projects = new Map();
  const { el } = mount({ tab: "projects" });
  assert.equal(el.querySelector(".ui-cal__stage"), null);
  setMaster("- [ ] t1");
  setTaskRecords({ t1: { name: "pick venue" } });
  projectStore.projects = new Map(Object.entries({ trip: { name: "Trip", status: "active", stages: [{ name: "Plan", tasks: ["t1"] }] } }));
  await vue.nextTick();
  assert.equal(el.querySelector(".ui-cal__stage").textContent, "Plan");
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});

test("Projects tab: two stages with one name both show", async () => {
  const { taskStore } = await import("#/entities/task/index.js");
  setMaster("- [ ] t1\n- [ ] t2");
  setTaskRecords({ t1: { name: "one" }, t2: { name: "two" } });
  projectStore.projects = new Map(Object.entries({ x: { name: "X", status: "active", stages: [{ name: "S", tasks: ["t1"] }, { name: "S", tasks: ["t2"] }] } }));
  const { el } = mount({ tab: "projects" });
  assert.deepEqual([...el.querySelectorAll(".ui-cal__stage")].map(g => g.textContent), ["S", "S"]);
  setMaster(""); setTaskRecords({}); projectStore.projects = new Map();
});
