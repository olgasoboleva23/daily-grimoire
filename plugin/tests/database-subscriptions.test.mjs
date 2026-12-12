import assert from "node:assert/strict";
import { test } from "node:test";
import { Component } from "obsidian";
import { watch } from "vue";
import { startDatabase } from "#/app/database.js";
import { Dish } from "#/entities/dish/index.js";
import { FoodDay, setFoodNote } from "#/entities/food-log/index.js";
import { useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { TaskEdit, useTaskStore } from "#/entities/task/index.js";
import { Journal, Measurement } from "#/entities/weight/index.js";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";

const taskStore = useTaskStore();

function observeModels(t) {
  const changes = [0, 0, 0, 0];
  [Dish, FoodDay, Journal, Measurement].forEach((model, index) => {
    t.after(model.subscribe(() => { changes[index]++; }));
  });
  return () => [...changes];
}

test("model reads see the active write, a synced replacement and recovery after a failed save", async t => {
  const { files, image, io } = await testDatabase(t);
  const empty = image();
  const events = [];
  t.after(FoodDay.watch((rows, event) => { events.push([event.kind, rows.map(row => row.note)]); }, () => {}));
  await FoodDay.transaction(() => {
    FoodDay.insert(FoodDay.table).values({ date: "2026-12-11", note: "first" }).run();
    assert.equal(FoodDay.all()[0].note, "first");
    return true;
  });
  assert.equal((await FoodDay.all())[0].note, "first");

  files[DATABASE] = empty;
  await database.refresh();
  assert.deepEqual(await FoodDay.all(), []);

  io.failing = 1;
  await assert.rejects(setFoodNote("2026-12-11", "retry"), /disk/);
  assert.deepEqual(await FoodDay.all(), []);
  await setFoodNote("2026-12-11", "retry");
  assert.deepEqual(events, [
    ["opened", []], ["saved", ["first"]], ["fileReplaced", []], ["saved", ["retry"]],
  ]);
});

test("a model read from another tab waits for the vault save and sees the last saved rows", async t => {
  const { app } = await testDatabase(t);
  await setFoodNote("2026-12-11", "saved");
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  t.mock.method(app.vault, "modifyBinary", async () => {
    started.resolve();
    await release.promise;
    throw new Error("disk");
  });

  const save = setFoodNote("2026-12-11", "edited");
  await started.promise;
  const rows = FoodDay.all();
  release.resolve();
  await assert.rejects(save, /disk/);
  assert.equal((await rows)[0].note, "saved");
});

test("a food save refreshes only Food; replacing the file and reopening refresh all stores once", async t => {
  const revisions = observeModels(t);
  let connectedWhenReady;
  t.after(watch(() => taskStore.ready, ready => {
    if (ready) connectedWhenReady = Boolean(database);
  }, { flush: "sync" }));

  const fixture = await testDatabase(t);
  const { files, image } = fixture;
  const products = useProductCatalogStore(), shopping = useShoppingListStore();
  assert.deepEqual(products.products, {});
  assert.deepEqual(shopping.entries, {});
  assert.equal(taskStore.ready, true);
  assert.equal(connectedWhenReady, true);

  const originalImage = image();
  await TaskEdit.transaction(tables => {
    tables.setRecord(1, { name: "Fresh task" });
    return true;
  });
  assert.equal(taskStore.records.get(1).name, "Fresh task");

  const originalRevisions = revisions();
  const originalProducts = products.products, originalEntries = shopping.entries;
  const originalTasks = taskStore.records;
  await setFoodNote("2026-12-11", "Food only");
  assert.deepEqual(revisions(), originalRevisions.map((value, i) => value + (i === 1 ? 1 : 0)));
  assert.equal(products.products, originalProducts);
  assert.equal(shopping.entries, originalEntries);
  assert.equal(taskStore.records, originalTasks);

  const beforeRefresh = revisions();
  files[DATABASE] = originalImage;
  await database.refresh();
  assert.deepEqual(revisions(), beforeRefresh.map(value => value + 1));
  assert.deepEqual(products.products, {});
  assert.deepEqual(shopping.entries, {});
  assert.deepEqual([...taskStore.records], []);

  fixture.plugin.unload();
  assert.equal(taskStore.ready, false);
  const beforeReopen = revisions();
  await testDatabase(t, fixture);
  assert.deepEqual(revisions(), beforeReopen.map(value => value + 1));
  assert.equal(taskStore.ready, true);
});

test("unloading during the first read leaves the task store unready", async t => {
  const { app, plugin, image } = await testDatabase(t);
  plugin.unload();
  const opening = new Component();
  opening.app = app;
  t.after(() => opening.unload());
  const read = Promise.withResolvers();
  const release = Promise.withResolvers();
  app.vault.readBinary = async () => {
    read.resolve();
    return release.promise;
  };

  const revisions = observeModels(t);
  const beforeOpen = revisions();
  const start = startDatabase(opening);
  await read.promise;
  opening.unload();
  release.resolve(image());
  await start;
  assert.equal(taskStore.ready, false);
  assert.deepEqual(revisions(), beforeOpen);
});

test("unloading drains accepted writes without notifying closed stores and reopens the saved image", async t => {
  const fixture = await testDatabase(t);
  const revisions = observeModels(t);
  await FoodDay.read(() => {});
  const beforeClose = revisions()[1];
  const original = fixture.app.vault.readBinary;
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  fixture.app.vault.readBinary = async file => {
    started.resolve();
    await release.promise;
    return original(file);
  };
  const first = setFoodNote("2026-12-11", "before unload");
  const second = setFoodNote("2026-12-12", "queued");
  await started.promise;
  fixture.plugin.unload();
  const reopening = testDatabase(t, fixture);
  release.resolve();
  await Promise.all([first, second, reopening]);
  assert.equal(revisions()[1], beforeClose + 1);
  const { readLog } = await import("./stubs/health.mjs");
  assert.deepEqual(await readLog("2026-12-11", "2026-12-12"), {
    "2026-12-11": { id: 1, eaten: [], note: "before unload" },
    "2026-12-12": { id: 2, eaten: [], note: "queued" },
  });
});
