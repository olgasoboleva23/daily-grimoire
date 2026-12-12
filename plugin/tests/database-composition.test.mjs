import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { tasks, task_steps as steps, task_subtasks as subtasks } from "#/shared/db/tables.js";
import { Collection } from "#/shared/db/collection.js";
import { taskDatabase } from "#/entities/task/index.js";
import { testDatabase } from "./stubs/database.mjs";

test("SQLite keeps steps and subtasks mutually exclusive, including when changing mode", async t => {
  await testDatabase(t);
  await Collection.write("tasks", ({ orm }) => {
    orm.insert(tasks).values({ id: 1 }).run();
    orm.insert(tasks).values({ id: 2 }).run();
    orm.insert(tasks).values({ id: 3, composition_mode: "steps" }).run();
    orm.insert(subtasks).values({ task_id: 1, position: 0, child_id: 2 }).run();
    orm.insert(steps).values({ task_id: 3, position: 0, name: "Wipe the shelf" }).run();
    return true;
  });

  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.insert(steps).values({ task_id: 1, position: 0, name: "Wipe the shelf" }).run()),
  /composition mode does not match steps/);
  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.insert(subtasks).values({ task_id: 3, position: 0, child_id: 2 }).run()),
  /composition mode does not match subtasks/);
  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.update(tasks).set({ composition_mode: "steps" }).where(eq(tasks.id, 1)).run()),
  /remove previous task composition/);

  const record = { composition_mode: "steps", steps: [
    { name: "Wipe the shelf", sticker: "shelf.png" }, { name: "Sweep the floor" },
  ] };
  await taskDatabase.write(tables => {
    tables.setRecord(1, record);
    return true;
  });
  assert.deepEqual(await taskDatabase.read(tables => tables.record(1)), record);
});
