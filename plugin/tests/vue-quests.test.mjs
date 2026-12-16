import "./stubs/dom.mjs";
import { activeLines, seedTasks } from "./stubs/task-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { TaskOccurrence } from "#/entities/task/model/taskOccurrence.js";
import { TaskOperations } from "#/entities/task/index.js";
import { mountCard } from "./stubs/widget.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";

let QuestsCard, loadQuests;

const dv = day => ({ current: () => ({ date: { toFormat: () => day } }) });
const tick = () => new Promise(r => setImmediate(r));

before(async () => {
  window.moment = () => ({ format: () => "2026-11-09" });
  QuestsCard = (await import("#/widgets/quests/ui/index.vue")).default;
  ({ loadQuests } = await import("#/widgets/quests/lib/quests.js"));
});

const NOTE = [
  "- [ ] 3 [due:: 2026-11-09]", "- [ ] 2 [due:: 2026-11-09]", "- [ ] 1 [due:: 2026-11-10]",
  "- [x] 4 [due:: 2026-11-09] [completion:: 2026-11-09]",
].join("\n");
const seed = () => seedTasks({
    1: { name: "later" }, 2: { name: "Walk", area: "body" },
    3: { name: "Read", area: "mind" }, 4: { name: "Tea", area: "rest" },
}, NOTE);

test("loadQuests: the day's open tasks (by area, then name), then its done ones", async t => {
  await testDatabase(t);
  await seed();
  const q = await loadQuests({ dv: dv("2026-11-09") });
  assert.equal(q.day, "2026-11-09");
  assert.deepEqual(q.open.map(r => r.label), ["🌺 Walk", "🔮 Read"]);
  assert.deepEqual(q.done.map(r => [r.label, r.done]), [["🌙 Tea", true]]);
});

test("loadQuests: occurrence overrides and inherited times follow calendar groups", async t => {
  await testDatabase(t);
  const date = "2026-11-09";
  await seedTasks({
    1: { name: "Eve", daytime: "evening" }, 2: { name: "Dawn", daytime: "morning" },
    3: { name: "Any" }, 4: { name: "Lunch", daytime: "morning" },
  }, [1, 2, 3, 4].map(id => `- [ ] ${id} [due:: ${date}]`).join("\n"));
  const [,,, lunch] = await TaskOccurrence.all();
  await TaskOccurrence.update(lunch.id, { daytime: "day" });
  const q = await loadQuests({ dv: dv(date) });
  assert.deepEqual(q.open.map(r => r.label), ["🌅 Dawn", "☀️ Lunch", "🌙 Eve", "Any"]);
});

test("QuestsCard: a row per task, a tick toggles the line through Tasks; an empty day says so", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { app } = await testDatabase(t);
  app.plugins = { plugins: { "obsidian-tasks-plugin": { apiV1: {
    executeToggleTaskDoneCommand: line => line.replace("[ ]", "[x]") + " [completion:: 2026-11-09]",
  } } } };
  await seed();
  const data = await loadQuests({ dv: dv("2026-11-09") });
  const w = mountCard(QuestsCard, data);
  assert.equal(w.findAll(".ui-quests__row").length, 3);
  assert.equal(w.findAll(".ui-quests__row--done").length, 1);
  await w.find(".ui-quests__row .ui-check").trigger("click");
  assert.match(w.text(), /5s.*Cancel/);
  t.mock.timers.tick(5000); await tick(); await tick();
  assert.equal((await activeLines())[1], "- [x] 2 [due:: 2026-11-09] [completion:: 2026-11-09]");
  const empty = mountCard(QuestsCard, { day: "x", open: [], done: [] });
  assert.ok(empty.find(".ui-empty").exists());
});

test("two pending checkboxes finish the selected copies after a repeat shifts their family", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { deferTick } = await import("#/features/complete-task/index.js");
  const { useTaskStore, pendingTasks, TasksPluginLine } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  const day = "2026-11-09", next = "2026-11-10";
  const daily = `- [ ] 1 [repeat:: every day] [due:: ${day}]`;
  const parent = daily.replace(1, 2), child = `    - [ ] 3 [due:: ${day}]`;
  const other = `- [ ] 4 [due:: ${day}]`;
  const text = [daily, parent, child, other, child].join("\n");
  const records = { 2: { subtasks: [3] }, 3: { name: "Walk" } };
  const { app } = await testDatabase(t);
  await seedTasks(records, text);
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: { executeToggleTaskDoneCommand(line) {
    const done = TasksPluginLine.place(line, day, true);
    return line.includes("[repeat::") ? line.replace(day, next) + "\n" + done : done;
  } } };
  const [first, , second] = taskStore.occurrences;
  deferTick(first);
  t.mock.timers.tick(1000);
  deferTick(second);
  t.mock.timers.tick(4000);
  await tick();
  const shifted = taskStore.occurrences.find(task => task.taskId === 3);
  const canCancel = pendingTasks.has(shifted.sourceKey);
  t.mock.timers.tick(1000);
  await tick();
  assert.deepEqual((await activeLines()), [
    daily.replace(day, next), TasksPluginLine.place(daily, day, true),
    parent.replace(day, next), child.replace(day, next),
    TasksPluginLine.place(parent, day, true), TasksPluginLine.place(child, day, true), other, child,
  ]);
  assert.ok(canCancel, "the shifted copy keeps its cancel button until its own timeout");
});

test("two sibling checkboxes queued together close their parent once", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { deferTick } = await import("#/features/complete-task/index.js");
  const { useTaskStore, TasksPluginLine } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  const lines = ["- [ ] 1", "    - [ ] 2", "    - [ ] 3"].map(line => line + " [due:: 2026-11-09]");
  const text = lines.join("\n"), day = "2026-11-09";
  const records = { 1: { subtasks: [2, 3] }, 2: {}, 3: {} };
  const { app } = await testDatabase(t);
  await seedTasks(records, text);
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: {
    executeToggleTaskDoneCommand: line => TasksPluginLine.place(line, day, true),
  } };
  taskStore.occurrences.slice(1).forEach(deferTick);
  t.mock.timers.tick(5000);
  await tick();
  assert.deepEqual((await activeLines()), lines.map(line => TasksPluginLine.place(line, day, true)));
});

test("a pending completion protects edited, reparented and replaced occurrences", async t => {
  const { tickTask } = await import("#/features/complete-task/index.js");
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  const parent = "- [ ] 1 [due:: 2026-11-09]", child = "    - [ ] 2 [due:: 2026-11-09]";
  for (const change of ["edit", "reparent", "replace by two identical copies", "remove second identical copy"]) {
    await t.test(change, async t => {
      const { app } = await testDatabase(t);
      const original = change === "remove second identical copy" ? [parent, child, child] : [parent, child];
      await seedTasks({ 1: {}, 2: {}, 3: {} }, original.join("\n"));
      const target = taskStore.occurrences.at(-1);
      let toggled = 0;
      app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: {
        executeToggleTaskDoneCommand: line => { toggled++; return line.replace("[ ]", "[x]"); },
      } };
      await TaskOperations.transaction(tables => {
        const row = TaskOccurrence.find(target.id);
        if (change === "edit") TaskOccurrence.update(row.id, { date: "2026-11-10" });
        else if (change === "reparent") {
          const newParent = tables.insert({ date: "2026-11-09", task_id: 3 }, null, 3);
          TaskOccurrence.update(row.id, { parent: newParent });
        } else {
          tables.replace([row], []);
          if (change === "replace by two identical copies") {
            tables.insert({ date: row.date, task_id: 2 }, row.parent, 3);
            tables.insert({ date: row.date, task_id: 2 }, row.parent, 4);
          }
        }
        return true;
      });
      const changed = await activeLines();
      assert.equal(await tickTask(target), false);
      assert.deepEqual(await activeLines(), changed);
      assert.equal(toggled, 0);
    });
  }
});
