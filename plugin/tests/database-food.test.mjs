import assert from "node:assert/strict";
import { test } from "node:test";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { taskDatabase, taskStore } from "#/entities/task/index.js";
import {
  foodLogRevision, readFoodFrequency, readLog, logEaten, setFoodNote,
} from "#/entities/food-log/index.js";
import { seedFood, seedMarket, testDatabase } from "./stubs/database.mjs";

test("food frequency counts dates across history and reports the last date inside the interval", async t => {
  await testDatabase(t);
  await seedMarket({
    products: { m1: { name: "Rice", type: "food" }, m2: { name: "Tea", type: "food" } },
    dishes: { d1: { name: "Porridge", ingredients: [{ item: "m1", amount: null }] } },
  });
  await seedFood({
    "2026-12-01": { eaten: ["m1", "m2"] },
    "2026-12-07": { eaten: ["m1", "m1", "d1"] },
    "2026-12-08": { eaten: ["d1"] },
    "2026-12-12": { eaten: ["m1", "d1"] },
  });
  const frequency = await readFoodFrequency("2026-12-07", "2026-12-08");

  assert.equal(frequency.size, 3);
  assert.deepEqual(frequency.get("m1"), { item: "m1", count: 3, last: "2026-12-07" });
  assert.deepEqual(frequency.get("m2"), { item: "m2", count: 1, last: null });
  assert.deepEqual(frequency.get("d1"), { item: "d1", count: 3, last: "2026-12-08" });
});

test("food edits persist alongside the same task occurrence across reopening", async t => {
  const { plugin, image, app, files, dirs, local, io } = await testDatabase(t);
  await seedMarket({ products: { m1: { name: "Tea", type: "food" } } });
  await taskDatabase.write(tables => {
    tables.setRecord("t1", { name: "Test" });
    tables.insert("- [ ] t1 [due:: 2026-12-11]", null, 3, 42);
    return true;
  });
  assert.equal(taskStore.records.get("t1").name, "Test");
  const row = await taskDatabase.read(tables => tables.row(42));
  assert.equal(row.position, 3);
  assert.equal(row.date, "2026-12-11");
  await logEaten(row.date, "m1");
  const saved = image();
  plugin.unload();
  await testDatabase(t, { app, files, dirs, local, io });
  assert.equal(image(), saved);
  assert.deepEqual(await readLog(row.date, row.date), { [row.date]: { eaten: ["m1"], note: "" } });
  assert.deepEqual(await taskDatabase.read(tables => tables.row(42)), row);
});

test("food and tasks share a write queue; a failed save preserves the last published week", async t => {
  const { files, image, io } = await testDatabase(t);
  await seedMarket({ products: { m1: { name: "Tea", type: "food" }, m2: { name: "Toast", type: "food" } } });
  const date = "2026-12-11";
  await Promise.all([
    logEaten(date, "m1"), taskDatabase.write(tables => { tables.setRecord("t1", { name: "First" }); return true; }),
    logEaten(date, "m1"), setFoodNote(date, "kept"),
  ]);
  assert.equal(taskStore.records.get("t1").name, "First");
  const synced = image(), revision = foodLogRevision.value;
  io.failing = 1;
  await assert.rejects(logEaten(date, "m2"), /disk/);
  assert.equal(image(), synced);
  assert.equal(foodLogRevision.value, revision);
  assert.deepEqual(await readLog(date, date), { [date]: { eaten: ["m1", "m1"], note: "kept" } });
  await setFoodNote(date, "new");
  files[DATABASE] = synced;
  await database.refresh();
  assert.equal((await readLog(date, date))[date].note, "kept");
  assert.equal(foodLogRevision.value, revision + 2);
});
