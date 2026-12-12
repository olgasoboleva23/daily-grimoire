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
    orm.insert(tasks).values({ id: "t1" }).run();
    orm.insert(tasks).values({ id: "t2" }).run();
    orm.insert(tasks).values({ id: "t3", composition_mode: "steps" }).run();
    orm.insert(subtasks).values({ task_id: "t1", position: 0, child_id: "t2" }).run();
    orm.insert(steps).values({ task_id: "t3", position: 0, name: "Wipe the shelf" }).run();
    return true;
  });

  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.insert(steps).values({ task_id: "t1", position: 0, name: "Wipe the shelf" }).run()),
  /FOREIGN KEY constraint failed/);
  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.insert(subtasks).values({ task_id: "t3", position: 0, child_id: "t2" }).run()),
  /FOREIGN KEY constraint failed/);
  await assert.rejects(Collection.write("tasks", ({ orm }) =>
    orm.update(tasks).set({ composition_mode: "steps" }).where(eq(tasks.id, "t1")).run()),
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
