import { TaskOccurrence } from "#/entities/task/model/taskOccurrence.js";
import { readLog, productMeal, dishMeal } from "./stubs/health.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { TaskOperations, useTaskStore } from "#/entities/task/index.js";
import {
  FoodDay, logEaten, readFoodFrequency, readFoodRange, setFoodNote,
} from "#/entities/food-log/index.js";
import { seedFood, seedMarket, testDatabase } from "./stubs/database.mjs";

const taskStore = useTaskStore();

test("food frequency counts dates across history and reports the last date inside the interval", async t => {
  await testDatabase(t);
  await seedMarket({
    products: { 1: { name: "Rice", type: "food" }, 2: { name: "Tea", type: "food" } },
    dishes: { 1: { name: "Porridge", ingredients: [{ item: 1, amount: null }] } },
  });
  await seedFood({
    "2026-12-01": { eaten: [productMeal(1), productMeal(2)] },
    "2026-12-07": { eaten: [productMeal(1), productMeal(1), dishMeal(1)] },
    "2026-12-08": { eaten: [dishMeal(1)] },
    "2026-12-12": { eaten: [productMeal(1), dishMeal(1)] },
  });
  const frequency = await readFoodFrequency("2026-12-07", "2026-12-08");

  assert.equal(frequency.size, 3);
  assert.deepEqual(frequency.get("product:1"), { item: productMeal(1), count: 3, last: "2026-12-07" });
  assert.deepEqual(frequency.get("product:2"), { item: productMeal(2), count: 1, last: null });
  assert.deepEqual(frequency.get("dish:1"), { item: dishMeal(1), count: 3, last: "2026-12-08" });
});

test("food edits persist alongside the same task occurrence across reopening", async t => {
  const { plugin, image, app, files, dirs, local, io } = await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Tea", type: "food" } } });
  const key = await TaskOperations.transaction(tables => {
    tables.setRecord(1, { name: "Test" });
    return tables.insert({ date: "2026-12-11", task_id: 1 }, null, 3);
  });
  assert.equal(taskStore.records.get(1).name, "Test");
  const row = await TaskOperations.read(tables => TaskOccurrence.find(key));
  assert.equal(row.position, 3);
  assert.equal(row.date, "2026-12-11");
  await logEaten(row.date, productMeal(1));
  const saved = image();
  plugin.unload();
  await testDatabase(t, { app, files, dirs, local, io });
  assert.equal(image(), saved);
  assert.deepEqual(await readLog(row.date, row.date), { [row.date]: { id: 1, eaten: [productMeal(1, 1)], note: "" } });
  assert.deepEqual(await TaskOperations.read(tables => TaskOccurrence.find(key)), row);
});

test("food and tasks share a write queue; a failed save preserves the last published week", async t => {
  const { files, image, io } = await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Tea", type: "food" }, 2: { name: "Toast", type: "food" } } });
  const date = "2026-12-11";
  await Promise.all([
    logEaten(date, productMeal(1)), TaskOperations.transaction(tables => { tables.setRecord(1, { name: "First" }); return true; }),
    logEaten(date, productMeal(1)), setFoodNote(date, "kept"),
  ]);
  assert.equal(taskStore.records.get(1).name, "First");
  const synced = image();
  let seen;
  t.after(FoodDay.watch(rows => { seen = rows; }, undefined,
    () => readFoodRange({ from: date, to: date })));
  await FoodDay.read(() => {});
  const previous = seen;
  io.failing = 1;
  await assert.rejects(logEaten(date, productMeal(2)), /disk/);
  assert.equal(image(), synced);
  assert.equal(seen, previous);
  assert.deepEqual(await readLog(date, date), { [date]: { id: 1, eaten: [productMeal(1, 1), productMeal(1, 2)], note: "kept" } });
  await setFoodNote(date, "new");
  files[DATABASE] = synced;
  await database.refresh();
  assert.equal((await readLog(date, date))[date].note, "kept");
  assert.notEqual(seen, previous);
  assert.equal(seen[date].note, "kept");
});

test("a stale food memo cannot overwrite a replacement on the same day with meals", async t => {
  await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Bread", type: "food" } } });
  const date = "2026-12-16";
  await logEaten(date, productMeal(1));
  await setFoodNote(date, "First");
  const { id, note } = (await readLog(date, date))[date];

  assert.equal(await setFoodNote(date, "Stale blank", undefined, ""), false);
  assert.equal(await setFoodNote(date, "", id, note), true);
  assert.equal(await setFoodNote(date, "Second", id, ""), true);
  assert.equal(await setFoodNote(date, "Stale", id, note), false);
  const day = (await readLog(date, date))[date];

  assert.equal(day.id, id);
  assert.equal(day.note, "Second");
  assert.equal(day.eaten.length, 1);
});
