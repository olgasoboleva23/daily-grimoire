import "./stubs/dom.mjs";
import { lineOf } from "./stubs/task-data.mjs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveTask, restoreTask, TaskOperations, useTaskStore } from "#/entities/task/index.js";
import { readTaskEdit } from "#/features/edit-task/index.js";
import { fixtureGroups } from "./stubs/task-data.mjs";
import { testDatabase } from "./stubs/database.mjs";

const taskStore = useTaskStore();

test("archive keeps closed history and independent plans, restore schedules a fresh family", async t => {
  const { io } = await testDatabase(t);
  const dates = ["2026-12-04", "2026-12-11"];
  const copies = dates.map(day => [
    `- [ ] 1 [repeat:: every week] [due:: ${day}]`,
    `    - [ ] 2 [due:: ${day}]`,
  ]);
  const history = `- [x] 3 [due:: ${dates[0]}] [completion:: ${dates[0]}]`;
  const separate = "- [ ] 3 [due:: 2026-12-06]";
  const variants = ["Legs", "Arms", "Core"];

  await TaskOperations.transaction(tables => {
    tables.setRecord(1, { name: "Физуха", recurrence_rule: "every week", subtasks: [2, 3], variants, current_variant: "Arms" });
    tables.setRecord(2, { name: "Тренировка" });
    tables.setRecord(3, { name: "Помыть голову" });
    tables.setRecord(4, { name: "Восстановление", subtasks: [2] });
    tables.replace([], fixtureGroups([...copies[0], `    ${history}`, ...copies[1], separate]));
    return true;
  });
  const [root, child, done, , , sunday] = taskStore.occurrences;
  const ids = taskStore.occurrences.map(task => task.id);

  io.failing = 1;
  await assert.rejects(archiveTask(root), /disk/);
  assert.deepEqual(taskStore.occurrences.map(task => task.id), ids);
  assert.equal(taskStore.archived.length, 0);

  assert.equal(await archiveTask(root), true);
  assert.deepEqual(taskStore.occurrences.map(task => [task.id, lineOf(task)]), [
    [done.id, history], [sunday.id, separate],
  ]);
  assert.equal(await readTaskEdit(child), null);
  const [archived] = taskStore.archived;
  assert.equal(archived.rule, "every week");
  io.failing = 1;
  await assert.rejects(restoreTask(archived, "2026-12-18"), /disk/);
  assert.equal(taskStore.archived[0].id, root.taskId);
  assert.equal(await restoreTask(archived, "2026-12-18"), true);
  const newId = taskStore.occurrences[0].id;
  assert.ok(newId > Math.max(...ids));
  assert.deepEqual(taskStore.occurrences.map(task => [task.taskId, task.date, task.parentId]), [
    [1, "2026-12-18", null], [2, "2026-12-18", newId], [3, "2026-12-18", newId],
    [3, dates[0], null], [3, "2026-12-06", null],
  ]);
  assert.deepEqual(taskStore.occurrences[0].task.variants, variants);
  assert.equal(taskStore.occurrences[0].task.currentVariant, "Arms");
  assert.deepEqual(taskStore.records.get(4).subtasks, [2]);
});

test("Pool-only archive restores with a date or back to Pool", async t => {
  const previousMoment = window.moment;
  window.moment = () => ({ format: () => "2026-12-11" });
  t.after(() => { window.moment = previousMoment; });
  await testDatabase(t);
  await TaskOperations.transaction(tables => {
    tables.setRecord(1, { name: "Учёба", pool: true });
    return true;
  });
  assert.equal(await archiveTask(taskStore.pool[0]), true);
  assert.equal(taskStore.archived[0].id, 1);
  assert.equal(await restoreTask(taskStore.archived[0], null), true);
  assert.equal(taskStore.pool[0].id, 1);
  assert.equal(await archiveTask(taskStore.pool[0]), true);
  assert.equal(await restoreTask(taskStore.archived[0], "2026-12-18"), true);
  assert.deepEqual(taskStore.occurrences.map(task => [task.taskId, task.date]), [[1, "2026-12-18"]]);
});

test("archiving a group protects a separately planned child and a shared child", async t => {
  const { seedTasks } = await import("./stubs/task-data.mjs");
  const { archiveChoices, deleteArchived } = await import("#/entities/task/index.js");
  await testDatabase(t);
  await seedTasks({
    1: { name: "Home", subtasks: [2, 3, 4] }, 2: { name: "Kitchen" },
    3: { name: "Floor" }, 4: { name: "Window" }, 5: { name: "Garden", subtasks: [4] },
  }, [
    "- [ ] 1 [due:: 2026-12-14]", "    - [ ] 2 [due:: 2026-12-14]",
    "    - [ ] 3 [due:: 2026-12-14]", "    - [ ] 4 [due:: 2026-12-14]",
    "- [ ] 3 [due:: 2026-12-17]", "- [x] 1 [completion:: 2026-12-10]",
    "    - [x] 2 [completion:: 2026-12-10]",
  ].join("\n"));
  const task = taskStore.catalog[0];
  const { eligible, kept } = await archiveChoices(task);
  assert.deepEqual(eligible, [2]);
  assert.deepEqual(kept, ["Floor", "Window"]);
  assert.ok(await archiveTask(task, eligible));
  assert.deepEqual(taskStore.archived.map(task => task.id), [1, 2]);
  assert.ok(await deleteArchived(taskStore.archived[0]));
  assert.deepEqual([...taskStore.records.keys()], [2, 3, 4, 5]);
  assert.deepEqual(taskStore.occurrences.map(t => [t.taskId, t.date, t.doneOn, t.parentId]), [
    [3, "2026-12-17", null, null], [2, null, "2026-12-10", null],
  ]);
});

test("archiving a parent keeps reusable, recurring and project children, including links added after confirmation", async t => {
  const { seedTasks } = await import("./stubs/task-data.mjs");
  const { seedProjects } = await import("./stubs/project-data.mjs");
  const { archiveChoices } = await import("#/entities/task/index.js");
  await testDatabase(t);
  await seedTasks({
    1: { name: "Weekend", subtasks: [2, 3, 4, 5] },
    2: { name: "Gym", pool: true },
    3: { name: "Water plants", recurrence_rule: "every week" },
    4: { name: "Plan trip" },
    5: { name: "Tidying", pool: false },
  });
  const parent = taskStore.catalog[0];
  const choices = await archiveChoices(parent);
  assert.deepEqual(choices, { eligible: [4, 5], kept: ["Gym", "Water plants"] });
  await seedProjects({ 10: { name: "Vacation", stages: [{ id: 11, name: "Planning", tasks: [4] }] } });
  assert.deepEqual(await archiveChoices(parent), { eligible: [5], kept: ["Gym", "Water plants", "Plan trip"] });
  assert.ok(await archiveTask(parent, choices.eligible));
  assert.deepEqual(taskStore.archived.map(task => task.id), [1, 5]);
  assert.deepEqual(taskStore.catalog.map(task => task.id), [2, 3, 4]);
});

test("archiving keeps training and stage links until permanent deletion", async t => {
  const { seedTasks } = await import("./stubs/task-data.mjs");
  const { seedProjects } = await import("./stubs/project-data.mjs");
  const { deleteArchived } = await import("#/entities/task/index.js");
  const { setTrainingTask, useFoodSettingsStore } = await import("#/entities/food-log/index.js");
  const { useProjectStore } = await import("#/entities/project/index.js");
  await testDatabase(t);
  await seedTasks({ 1: { name: "Walk" }, 2: { name: "Run" },
    3: { name: "Outdoors", subtasks: [1, 2] } });
  await seedProjects({ 1: { name: "Fitness", stages: [{ id: 1, name: "A", tasks: [1, 2] }] } });
  const food = useFoodSettingsStore();
  const projects = useProjectStore();
  await setTrainingTask(1);
  await archiveTask(taskStore.catalog[0]);
  assert.equal(food.settings.task, 1);
  assert.deepEqual([...projects.inProject], [1, 2]);
  await deleteArchived(taskStore.archived[0]);
  assert.equal(food.settings.task, undefined);
  assert.deepEqual([...projects.inProject], [2]);
  assert.deepEqual(taskStore.records.get(3).subtasks, [2]);
  assert.ok(await setTrainingTask(2));
  const { Notice } = await import("obsidian");
  Notice.last = "";
  assert.equal(await setTrainingTask(1), false);
  assert.match(Notice.last, /task changed/);
  assert.equal(food.settings.task, 2);
});
