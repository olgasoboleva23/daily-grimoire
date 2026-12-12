import assert from "node:assert/strict";
import { test } from "node:test";
import { Component } from "obsidian";
import { watch } from "vue";
import { startDatabase } from "#/app/database.js";
import { dishRevision } from "#/entities/dish/index.js";
import { foodLogRevision, setFoodNote } from "#/entities/food-log/index.js";
import { useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { taskDatabase, taskStore } from "#/entities/task/index.js";
import { journalRevision, weightRevision } from "#/entities/weight/index.js";
import { DATABASE } from "#/shared/config/paths.js";
import { Collection } from "#/shared/db/collection.js";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";

const revisions = () => [dishRevision, foodLogRevision, journalRevision, weightRevision]
  .map(revision => revision.value);

test("reads, writes and notifications share one ORM until SQLite replaces the connection", async t => {
  const { files, image, io } = await testDatabase(t);
  const empty = image();
  const current = () => Collection.read(({ orm }) => orm);
  const opened = await current();
  let notified;
  t.after(Collection.watch({ onChange: ({ orm }) => { notified = orm; } }));

  await Collection.write("food", ({ orm }) => {
    assert.equal(orm, opened);
    return true;
  });
  assert.equal(notified, opened);
  await setFoodNote("2026-12-11", "first");
  assert.equal(await current(), opened);

  files[DATABASE] = empty;
  await database.refresh();
  const synced = await current();
  assert.notEqual(synced, opened);
  assert.equal(notified, synced);

  io.failing = 1;
  await assert.rejects(setFoodNote("2026-12-11", "retry"), /disk/);
  const restored = await current();
  assert.notEqual(restored, synced);
  await setFoodNote("2026-12-11", "retry");
  assert.equal(notified, restored);
  assert.equal(await current(), restored);
});

test("a food save refreshes only Food; replacing the file and reopening refresh all stores once", async t => {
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
  await taskDatabase.write(tables => {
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
  const beforeClose = foodLogRevision.value;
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
  assert.equal(foodLogRevision.value, beforeClose + 1);
  const { readLog } = await import("#/entities/food-log/index.js");
  assert.deepEqual(await readLog("2026-12-11", "2026-12-12"), {
    "2026-12-11": { eaten: [], note: "before unload" },
    "2026-12-12": { eaten: [], note: "queued" },
  });
});
