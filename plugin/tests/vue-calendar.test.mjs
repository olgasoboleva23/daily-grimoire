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

test("the week fan previews the task and places it on the sector date, completed only on its outer arc", async () => {
  const { el, placed } = mount();
  const source = card(el, "plan trip");
  for (const done of [false, true]) {
    let preview;
    const dataTransfer = { setData() {}, setDragImage(image) { preview = image; } };
    fire(source, "dragstart", { clientX: 200, clientY: 180, dataTransfer });
    assert.equal(preview.textContent, "plan trip");
    await new Promise(resolve => setTimeout(resolve));
    const sectors = el.querySelectorAll(".ui-day-fan__day");
    assert.equal(sectors.length, 7);
    assert.equal(sectors[3].querySelector(".ui-day-fan__done"), null); // tomorrow
    const target = sectors[1].querySelector(done ? ".ui-day-fan__done" : ".ui-day-fan__sector");
    fire(target, "dragover");
    await vue.nextTick();
    assert.ok(done ? target.classList.contains("ui-day-fan__done--over") : sectors[1].querySelector(".ui-day-fan__ring"));
    fire(target, "drop"); fire(target, "drop");
    fire(source, "dragend");
    await vue.nextTick();
  }
  assert.deepEqual(placed, [["plan trip", "2026-11-03", false], ["plan trip", "2026-11-03", true]]);
});

test("in the desktop month, Move picks the planned or completed half of a day; Cancel exits without placing", async () => {
  const { el, placed, st } = mount({ view: "month" });
  const walk = row(el, "walk"), trip = card(el, "plan trip");
  for (const [source, day, action] of [
    [walk, "2026-11-10", "Запланировать"], [trip, "2026-11-03", "Выполнено"],
  ]) {
    source.querySelector('button[aria-label="Перенести"]').click();
    await vue.nextTick();
    el.querySelector(`button[aria-label="${action} · ${day}"]`).click();
    await vue.nextTick();
    assert.equal(st.view, "month");
  }
  const move = row(el, "walk").querySelector('button[aria-label="Перенести"]');
  move.click();
  await vue.nextTick();
  el.querySelector('span[role="status"] + button').click();
  await vue.nextTick();
  assert.ok(row(el, "walk"));
  assert.deepEqual(placed, [["walk", "2026-11-10", false], ["plan trip", "2026-11-03", true]]);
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
async function expandGroup(root, selector) {
  const toggle = root.querySelector(selector);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  toggle.click();
  await vue.nextTick();
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  return toggle;
}
async function menu(root) {
  button(root, "Task actions").click();
  await vue.nextTick();
}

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

test("phone: complete outside the menu, expire after 3 s, confirm only the same action", async t => {
  phone(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { el, ticked, unplanned } = mount();
  const walk = row(el, "walk"), write = row(el, "write");
  const done = button(walk, "complete task");
  done.click();
  await vue.nextTick();
  assert.match(done.textContent, /✓\?/);
  t.mock.timers.tick(3000);
  await vue.nextTick();
  assert.equal(done.getAttribute("aria-label"), "complete task");
  done.click();
  button(write, "complete task").click(); // another task's first tap
  assert.deepEqual(ticked, []);
  t.mock.timers.tick(2999);
  done.click();
  assert.deepEqual(ticked.map(t => t.text), ["walk"]);
  await menu(write);
  const undate = button(write, "remove date");
  undate.click();
  await vue.nextTick();
  assert.match(undate.textContent, /Confirm/);
  assert.deepEqual(unplanned, []);
  undate.click();
  assert.deepEqual(unplanned, ["write"]);
  await expandGroup(el, ".ui-cal__group");
  const plan = card(el, "plan trip");
  const primary = button(plan, "complete task");
  primary.click(); primary.click();
  assert.deepEqual(ticked.map(t => t.text), ["walk", "plan trip"]);
  const disabled = mount({}, null);
  await expandGroup(disabled.el, ".ui-cal__group");
  const other = card(disabled.el, "plan trip");
  await menu(other);
  assert.ok(button(other, "delete task"));
  assert.equal(button(other, "complete task"), null);
});

test("phone: Regulars count includes paused tasks, menu confirms pause, resume, skip and delete", async t => {
  phone(t);
  const { el, view } = mount({ tab: "regulars" }, {}, { poolLines: [], tasks: [
    task(" ", "#area/body stretch [repeat:: every day] [due:: 2026-11-04]"),
    task(" ", "#area/body read [repeat:: every week]"),
  ] });
  const group = el.querySelector(".ui-cal__group");
  assert.match(group.textContent, /Body/);
  assert.equal(group.querySelector(".ui-foldable-panel__count").textContent, "2");
  assert.equal(group.getAttribute("aria-expanded"), "false");
  group.click();
  await vue.nextTick();
  const calls = [];
  view.actions.pauseOrResume = t => calls.push(t.text);
  view.actions.remove = t => calls.push("delete " + t.text);
  view.actions.skip = t => calls.push("skip " + t.text);
  for (const name of ["stretch", "read"]) {
    const c = card(el, name);
    await menu(c);
    const pause = [...c.querySelectorAll("button")].find(b => /^(pause|resume):/.test(b.getAttribute("aria-label")));
    const before = calls.length;
    pause.click();
    assert.equal(calls.length, before);
    pause.click();
    assert.equal(calls.at(-1), name);
  }
  const del = button(card(el, "read"), "delete task");
  del.click(); assert.equal(calls.length, 2);
  del.click(); assert.equal(calls.at(-1), "delete read");
  const skip = button(card(el, "stretch"), "skip this time");
  skip.click(); assert.equal(calls.length, 3);
  skip.click(); assert.equal(calls.at(-1), "skip stretch");
});

test("phone: pool creates an open copy and Missed completes on the original date", async t => {
  phone(t);
  const { el, view } = mount({ tab: "pool" }, {}, {
    tasks: [task(" ", "late chore [due:: 2026-11-02]"), task(" ", "move chore [due:: 2026-11-01]")],
    poolLines: [Task.of({ id: "t900", pool: true, rec: { name: "pool chore" }, path: "Pool.md" })],
  });
  const added = [], completed = [], today = [];
  view.actions.fromPool = (t, day, done) => added.push([t.text, day, done]);
  view.actions.doneOnItsDay = t => completed.push([t.text, t.date]);
  view.actions.toToday = t => today.push(t.text);
  const group = await expandGroup(el, ".ui-cal__group");
  assert.equal(group.querySelector(".ui-foldable-panel__count").textContent, "1");
  const pool = card(el, "pool chore");
  await menu(pool);
  const add = button(pool, "add to today");
  add.click(); assert.deepEqual(added, []);
  add.click(); assert.deepEqual(added, [["pool chore", TODAY, false]]);
  await vue.nextTick();
  const picker = pool.querySelector('input[type="date"]');
  let opened = 0;
  picker.showPicker = () => { opened++; };
  const pick = button(pool, "Pick a date…");
  pick.click(); assert.equal(opened, 0);
  pick.click(); assert.equal(opened, 1);
  picker.value = "2026-11-05";
  picker.dispatchEvent(new Event("change"));
  assert.deepEqual(added.at(-1), ["pool chore", "2026-11-05", false]);
  const header = await expandGroup(el, ".ui-missed > .ui-foldable-panel__head button");
  assert.equal(header.querySelector(".ui-foldable-panel__count").textContent, "2");
  const [late, move] = el.querySelectorAll(".ui-missed__row");
  const done = button(late, "done on 2026-11-02");
  done.click(); assert.deepEqual(completed, []);
  done.click(); assert.deepEqual(completed, [["late chore", "2026-11-02"]]);
  await menu(move);
  assert.equal(header.querySelector(".ui-foldable-panel__count").textContent, "1");
  const toToday = button(move, "move to today");
  toToday.click(); assert.deepEqual(today, []);
  toToday.click(); assert.deepEqual(today, ["move chore"]);
});

test("desktop Missed starts folded and counts the same tasks it reveals", async () => {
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
  const moved = [];
  view.actions.toToday = t => moved.push(t.text);
  button(rows[0], "move to today").click();
  await vue.nextTick();
  assert.deepEqual(moved, ["late chore"]);
  assert.equal(header.querySelector(".ui-foldable-panel__count").textContent, "1");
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
