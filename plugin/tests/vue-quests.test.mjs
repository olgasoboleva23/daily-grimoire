import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { mountCard } from "./stubs/widget.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { TASKS, TASK_RECORDS } from "#/shared/config/index.js";

let QuestsCard, loadQuests;
const MASTER = `${TASKS}/Master.md`;
const dv = day => ({ current: () => ({ date: { toFormat: () => day } }) });
const tick = () => new Promise(r => setImmediate(r));

before(async () => {
  window.moment = () => ({ format: () => "2026-11-09" });
  QuestsCard = (await import("#/widgets/quests/ui/index.vue")).default;
  ({ loadQuests } = await import("#/widgets/quests/lib/quests.js"));
});

const NOTE = [
  "- [ ] t3 [due:: 2026-11-09]", "- [ ] t2 [due:: 2026-11-09]", "- [ ] t1 [due:: 2026-11-10]",
  "- [x] t4 [due:: 2026-11-09] [completion:: 2026-11-09]",
].join("\n");
const seed = () => {
  setMaster(NOTE);
  setTaskRecords({
    t1: { name: "later" }, t2: { name: "Walk", area: "body" },
    t3: { name: "Read", area: "mind" }, t4: { name: "Tea", area: "rest" },
  });
};

test("loadQuests: the day's open tasks (by area, then name), then its done ones", async () => {
  seed();
  const q = await loadQuests({ dv: dv("2026-11-09") });
  assert.equal(q.day, "2026-11-09");
  assert.deepEqual(q.open.map(r => r.label), ["🌺 Walk", "🔮 Read"]);
  assert.deepEqual(q.done.map(r => [r.label, r.done]), [["🌙 Tea", true]]);
});

test("loadQuests: a task with a time carries its mark and goes after the untimed ones", async () => {
  setMaster("- [ ] t1 [due:: 2026-11-09]\n- [ ] t2 [due:: 2026-11-09]\n- [ ] t3 [due:: 2026-11-09]");
  setTaskRecords({ t1: { name: "Eve", daytime: "evening" }, t2: { name: "Dawn", daytime: "morning" }, t3: { name: "Any" } });
  const q = await loadQuests({ dv: dv("2026-11-09") });
  assert.deepEqual(q.open.map(r => r.label), ["🌅 Dawn", "Any", "🌙 Eve"]);
});

test("QuestsCard: a row per task, a tick toggles the line through Tasks; an empty day says so", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { files, app } = vault({ [MASTER]: NOTE });
  app.plugins = { plugins: { "obsidian-tasks-plugin": { apiV1: {
    executeToggleTaskDoneCommand: line => line.replace("[ ]", "[x]"),
  } } } };
  seed();
  const data = await loadQuests({ dv: dv("2026-11-09") });
  const w = mountCard(QuestsCard, data);
  assert.equal(w.findAll(".ui-quests__row").length, 3);
  assert.equal(w.findAll(".ui-quests__row--done").length, 1);
  await w.find(".ui-quests__row .ui-check").trigger("click");
  assert.match(w.text(), /5 с.*Отменить/);
  t.mock.timers.tick(5000); await tick(); await tick();
  assert.equal(files[MASTER].split("\n")[1], "- [x] t2 [due:: 2026-11-09]");
  const empty = mountCard(QuestsCard, { day: "x", open: [], done: [] });
  assert.ok(empty.find(".ui-empty").exists());
});

test("two pending checkboxes finish the selected copies after a repeat shifts their family", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { deferTick } = await import("#/features/complete-task/index.js");
  const { taskStore, pendingTasks, taskLine } = await import("#/entities/task/index.js");
  const day = "2026-11-09", next = "2026-11-10";
  const daily = `- [ ] t1 [repeat:: every day] [due:: ${day}]`;
  const parent = daily.replace("t1", "t2"), child = `    - [ ] t3 [due:: ${day}]`;
  const other = `- [ ] t4 [due:: ${day}]`;
  const text = [daily, parent, child, other, child].join("\n");
  const records = { t2: { subtasks: ["t3"] }, t3: { name: "Walk" } };
  const { app, files } = vault({ [MASTER]: text, [TASK_RECORDS]: JSON.stringify(records) });
  setMaster(text);
  setTaskRecords(records);
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: { executeToggleTaskDoneCommand(line) {
    const done = taskLine.place(line, day, true);
    return line.includes("[repeat::") ? line.replace(day, next) + "\n" + done : done;
  } } };
  const [first, , second] = taskStore.tasks;
  deferTick(first);
  t.mock.timers.tick(1000);
  deferTick(second);
  t.mock.timers.tick(4000);
  await tick();
  setMaster(files[MASTER]);
  const shifted = taskStore.tasks.find(task => task.id === "t3");
  const canCancel = pendingTasks.has(shifted.sourceKey);
  t.mock.timers.tick(1000);
  await tick();
  assert.deepEqual(files[MASTER].split("\n"), [
    daily.replace(day, next), taskLine.place(daily, day, true),
    parent.replace(day, next), child.replace(day, next),
    taskLine.place(parent, day, true), taskLine.place(child, day, true), other, child,
  ]);
  assert.ok(canCancel, "the shifted copy keeps its cancel button until its own timeout");
});

test("two sibling checkboxes queued together close their parent once", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { deferTick } = await import("#/features/complete-task/index.js");
  const { taskStore, taskLine } = await import("#/entities/task/index.js");
  const lines = ["- [ ] t1", "    - [ ] t2", "    - [ ] t3"];
  const text = lines.join("\n"), day = "2026-11-09";
  const records = { t1: { subtasks: ["t2", "t3"] }, t2: {}, t3: {} };
  const { app, files } = vault({ [MASTER]: text, [TASK_RECORDS]: JSON.stringify(records) });
  setMaster(text);
  setTaskRecords(records);
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: {
    executeToggleTaskDoneCommand: line => taskLine.place(line, day, true),
  } };
  taskStore.tasks.slice(1).forEach(deferTick);
  t.mock.timers.tick(5000);
  await tick();
  assert.deepEqual(files[MASTER].split("\n"), lines.map(line => taskLine.place(line, day, true)));
});

test("a pending completion protects edited lines, changed parents and ambiguous copies", async () => {
  const { tickTask } = await import("#/features/complete-task/index.js");
  const { taskStore } = await import("#/entities/task/index.js");
  const parent = "- [ ] t1", child = "    - [ ] t2";
  for (const [original, selected, changed] of [
    [[parent, child], 1, [parent, child + " [start:: 2026-11-10]"]],
    [[parent, child], 1, ["- [ ] t3", child]],
    [[parent, child], 1, [parent, child, child]],
    [[parent, child, child], 2, ["# Tasks", parent, child, child]],
  ]) {
    const { files } = vault({ [MASTER]: original.join("\n") });
    setMaster(files[MASTER]);
    setTaskRecords({});
    const target = taskStore.tasks[selected];
    files[MASTER] = changed.join("\n");
    assert.equal(await tickTask(target), null);
    assert.equal(files[MASTER], changed.join("\n"));
  }
});
