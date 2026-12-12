import "./stubs/dom.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveTask, restoreTask, TaskEdit, useTaskStore } from "#/entities/task/index.js";
import { readTaskEdit } from "#/features/edit-task/index.js";
import { fixtureTaskRows } from "./stubs/task-data.mjs";
import { testDatabase } from "./stubs/database.mjs";

const taskStore = useTaskStore();

test("archive and restore keep both occurrence IDs, subtask links and closed history", async t => {
  const { io } = await testDatabase(t);
  const dates = ["2026-12-04", "2026-12-11"];
  const copies = dates.map(day => [
    `- [ ] 1 [repeat:: every week] [due:: ${day}]`,
    `    - [ ] 2 [due:: ${day}]`,
  ]);
  const history = `- [x] 3 [due:: ${dates[0]}] [completion:: ${dates[0]}]`;
  const separate = "- [ ] 3 [due:: 2026-12-06]";
  const variants = ["Legs", "Arms", "Core"];

  await TaskEdit.transaction(tables => {
    tables.setRecord(1, { name: "Физуха", subtasks: [2, 3], variants, current_variant: "Arms" });
    tables.setRecord(2, { name: "Тренировка" });
    tables.setRecord(3, { name: "Помыть голову" });
    tables.setRecord(4, { name: "Восстановление", subtasks: [2] });
    tables.replace([], fixtureTaskRows([...copies[0], `    ${history}`, ...copies[1], separate]));
    return true;
  });
  const [root, child, done, , , sunday] = taskStore.tasks;
  const ids = taskStore.tasks.map(task => task.src.dbId);

  io.failing = 1;
  await assert.rejects(archiveTask(root), /disk/);
  assert.deepEqual(taskStore.tasks.map(task => task.src.dbId), ids);
  assert.equal(taskStore.archived.length, 0);

  assert.equal(await archiveTask(root), true);
  assert.deepEqual(taskStore.tasks.map(task => [task.src.dbId, task.src.raw]), [
    [done.src.dbId, history], [sunday.src.dbId, separate],
  ]);
  assert.equal(await readTaskEdit(child), null);
  const [archived] = taskStore.archived;
  assert.deepEqual(archived.rec.archived, copies.map(lines => lines.join("\n")));
  assert.deepEqual(await TaskEdit.read(tables => tables.archivedCopies(root.id)
    .map(rows => rows.map(row => [row.id, row.parent, row.date]))), [
    [[ids[0], null, dates[0]], [ids[1], ids[0], dates[0]]],
    [[ids[3], null, dates[1]], [ids[4], ids[3], dates[1]]],
  ]);

  io.failing = 1;
  await assert.rejects(restoreTask(archived, ["2026-12-18", null]), /disk/);
  assert.deepEqual(taskStore.archived[0].rec.archived, archived.rec.archived);
  assert.equal(await restoreTask(archived, ["2026-12-18", null]), true);
  assert.deepEqual(taskStore.tasks.map(task => task.src.dbId), ids);
  assert.deepEqual(taskStore.tasks.map(task => [task.date, task.src.parent]), [
    ["2026-12-18", undefined], ["2026-12-18", ids[0]], [dates[0], undefined],
    [null, undefined], [null, ids[3]], ["2026-12-06", undefined],
  ]);
  assert.deepEqual(taskStore.tasks[0].variants, variants);
  assert.equal(taskStore.tasks[0].current_variant, "Arms");
  assert.deepEqual(taskStore.records.get(4).subtasks, [2]);
});

test("Pool-only archive restores with a date or back to Pool", async t => {
  const previousMoment = window.moment;
  window.moment = () => ({ format: () => "2026-12-11" });
  t.after(() => { window.moment = previousMoment; });
  await testDatabase(t);
  await TaskEdit.transaction(tables => {
    tables.setRecord(1, { name: "Учёба", pool: true });
    return true;
  });
  assert.equal(await archiveTask(taskStore.pool[0]), true);
  assert.equal(taskStore.archived[0].id, 1);
  assert.equal(await restoreTask(taskStore.archived[0], null), true);
  assert.equal(taskStore.pool[0].id, 1);
  assert.equal(await archiveTask(taskStore.pool[0]), true);
  assert.equal(await restoreTask(taskStore.archived[0], "2026-12-18"), true);
  assert.deepEqual(taskStore.tasks.map(task => [task.id, task.date]), [[1, "2026-12-18"]]);
});
