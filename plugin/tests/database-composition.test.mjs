import { TaskSubtask } from "#/entities/task/model/taskSubtask.js";
import { TaskStep } from "#/entities/task/model/taskStep.js";
import { Sticker } from "#/entities/task/model/sticker.js";
import { Task } from "#/entities/task/model/task.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { tasks, task_steps as steps, task_subtasks as subtasks } from "#/shared/db/tables.js";
import { TaskOperations } from "#/entities/task/index.js";
import { testDatabase } from "./stubs/database.mjs";

test("tasks and steps share one sticker per vault path and can change it independently", async t => {
  await testDatabase(t);
  const path = "Assets/stickers/leaf.webp";
  const other = "Other/leaf.webp";
  const id = await TaskOperations.transaction(edit => edit.addRecord({
    name: "Kitchen", sticker: { path }, composition_mode: "steps",
    steps: [{ name: "Sweep", sticker: { path } }, { name: "Dust", sticker: { path: other } }],
  }));
  const task = await TaskOperations.show(id);
  const [sweep, dust] = task.steps;
  const shared = task.sticker.id;
  assert.equal((await Task.find(id)).sticker_id, shared);
  assert.equal((await TaskStep.find(sweep.id)).sticker_id, shared);
  assert.deepEqual(sweep.sticker, { id: shared, path });
  assert.notEqual(shared, dust.sticker.id);
  assert.equal(dust.sticker.path, other);
  assert.equal((await Sticker.all()).length, 2);

  await TaskOperations.transaction(edit => edit.saveRecords({ [id]: { sticker: null } }));
  assert.equal((await Task.find(id)).sticker_id, null);
  assert.deepEqual((await TaskOperations.show(id)).steps, task.steps);
  await Sticker.update(shared, { path: "Assets/stickers/new.webp" });
  assert.deepEqual((await TaskOperations.show(id)).steps[0].sticker,
    { id: shared, path: "Assets/stickers/new.webp" });
});

test("SQLite keeps steps and subtasks mutually exclusive, including when changing mode", async t => {
  await testDatabase(t);
  await Task.transaction(() => {
    Task.insert().values({ name: "Task", id: 1 }).run();
    Task.insert().values({ name: "Task", id: 2 }).run();
    Task.insert().values({ name: "Task", id: 3, composition_mode: "steps" }).run();
    TaskSubtask.insert().values({ task_id: 1, position: 0, child_id: 2 }).run();
    TaskStep.insert().values({ task_id: 3, position: 0, name: "Wipe the shelf" }).run();
    return true;
  });

  await assert.rejects(Task.transaction(() =>
    TaskStep.insert().values({ task_id: 1, position: 0, name: "Wipe the shelf" }).run()),
  /composition mode does not match steps/);
  await assert.rejects(Task.transaction(() =>
    TaskSubtask.insert().values({ task_id: 3, position: 0, child_id: 2 }).run()),
  /composition mode does not match subtasks/);
  await assert.rejects(Task.transaction(() =>
    Task.updateTable().set({ composition_mode: "steps" }).where(eq(tasks.id, 1)).run()),
  /remove previous task composition/);

  const record = { name: "Clean", composition_mode: "steps", steps: [
    { name: "Wipe the shelf", sticker: { path: "Assets/shelf.png" } }, { name: "Sweep the floor" },
  ] };
  await TaskOperations.transaction(tables => {
    tables.setRecord(1, record);
    return true;
  });
  const getTask = () => TaskOperations.read(edit => edit.record(1));
  const [shelf, floor] = (await getTask()).steps;
  assert.deepEqual([shelf, floor], [
    { id: 2, name: "Wipe the shelf", sticker: { id: 1, path: "Assets/shelf.png" } }, { id: 3, name: "Sweep the floor" },
  ]);
  await TaskOperations.transaction(edit => {
    edit.setRecord(1, { ...record, steps: [floor, { ...shelf, name: "Polish the shelf" }] });
    return true;
  });
  assert.deepEqual((await getTask()).steps, [floor, { ...shelf, name: "Polish the shelf" }]);
});


test("removing and reordering siblings preserves their subtask link IDs", async t => {
  await testDatabase(t);
  await TaskOperations.transaction(edit => {
    for (let id = 1; id <= 4; id++) edit.addRecord({ name: String(id) });
    edit.setRecord(1, { name: "Task", subtasks: [2, 3, 4] });
    return true;
  });

  const links = () => Task.read(() => TaskSubtask.select({
    id: subtasks.id, child: subtasks.child_id,
  }).where(eq(subtasks.task_id, 1)).orderBy(subtasks.position).all());
  const [first, , last] = await links();
  await TaskOperations.transaction(edit => {
    edit.setRecord(1, { name: "Task", subtasks: [4, 2] });
    return true;
  });
  assert.deepEqual(await links(), [last, first]);
});
