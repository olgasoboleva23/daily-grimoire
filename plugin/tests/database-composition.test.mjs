import assert from "node:assert/strict";
import { test } from "node:test";
import { Collection } from "#/shared/db/collection.js";
import { taskDatabase } from "#/entities/task/index.js";
import { testDatabase } from "./stubs/database.mjs";

test("SQLite keeps steps and subtasks mutually exclusive, including when changing mode", async t => {
  await testDatabase(t);
  await Collection.write("tasks", ({ insert }) => {
    insert("tasks", { id: "t1" });
    insert("tasks", { id: "t2" });
    insert("tasks", { id: "t3", composition_mode: "steps" });
    insert("task_subtasks", { task_id: "t1", position: 0, child_id: "t2" });
    insert("task_steps", { task_id: "t3", position: 0, name: "Wipe the shelf" });
    return true;
  });

  await assert.rejects(Collection.write("tasks", ({ insert }) =>
    insert("task_steps", { task_id: "t1", position: 0, name: "Wipe the shelf" })),
  /FOREIGN KEY constraint failed/);
  await assert.rejects(Collection.write("tasks", ({ insert }) =>
    insert("task_subtasks", { task_id: "t3", position: 0, child_id: "t2" })),
  /FOREIGN KEY constraint failed/);
  await assert.rejects(Collection.write("tasks", ({ update }) =>
    update("tasks", { composition_mode: "steps" }, { id: "t1" })),
  /FOREIGN KEY constraint failed/);

  const record = { composition_mode: "steps", steps: [
    { name: "Wipe the shelf", sticker: "shelf.png" }, { name: "Sweep the floor" },
  ] };
  await taskDatabase.write(tables => {
    tables.setRecord("t1", record);
    return true;
  });
  assert.deepEqual(await taskDatabase.read(tables => tables.record("t1")), record);
});
