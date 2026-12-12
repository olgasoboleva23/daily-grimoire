import { seedRecords } from "./stubs/records.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/sql-js";
import initSqlJs from "sql.js";
import { settingsStore, saveConfig, DATABASE } from "#/shared/config/index.js";
import { writePreferences } from "#/shared/db/preferences.js";
import { settings } from "#/shared/db/tables.js";
import { Collection } from "#/shared/db/collection.js";
import { database } from "#/shared/db/connection.js";
import { CycleLog } from "#/entities/cycle/model/cycleLog.js";
import { CycleBoundary } from "#/entities/cycle/model/cycleBoundary.js";
import { testDatabase } from "./stubs/database.mjs";

const boundary = { kind: "start", date: "2026-10-01" };

test("scoped readers subscribe before or after startup and unsubscribe independently", async t => {
  const first = [], second = [];
  const subscribe = values => CycleBoundary.watch(rows => values.push(rows));
  const off = subscribe(first);
  t.after(off);
  assert.deepEqual(first, []);
  await testDatabase(t);
  await seedRecords(CycleBoundary, { 1: boundary });
  assert.deepEqual(first, [[], [{ id: 1, ...boundary }]]);
  const otherOff = subscribe(second);
  t.after(otherOff);
  const cancelled = [];
  subscribe(cancelled)();
  await database.read(() => {});
  assert.deepEqual(second, [[{ id: 1, ...boundary }]]);
  assert.deepEqual(cancelled, []);
  off();
  await seedRecords(CycleBoundary, {});
  assert.deepEqual(first, [[], [{ id: 1, ...boundary }]]);
  assert.deepEqual(second, [[{ id: 1, ...boundary }], []]);
  otherOff();
  await seedRecords(CycleBoundary, { 1: boundary });
  assert.equal(second.length, 2);
});

test("Cycle subscribes after startup and keeps the same log when the period changes", async t => {
  await testDatabase(t);
  await seedRecords(CycleBoundary, { 1: boundary });
  await saveConfig({ cycle: { period: 4 } });
  const { useCycleStore } = await import("#/entities/cycle/model/store/cycle.js");
  const cycleStore = useCycleStore();
  await database.read(() => {});
  const log = cycleStore.log;
  assert.deepEqual(log, [{ id: 1, ...boundary }]);
  const journal = new CycleLog(log);
  assert.equal(journal.on("2026-10-02", cycleStore.period).period, 4);

  await saveConfig({ cycle: { period: 6 } });
  assert.equal(cycleStore.log, log);
  assert.equal(journal.on("2026-10-02", cycleStore.period).period, 6);
});

test("Cycle follows database replacements and ignores reads from an unloaded plugin", async t => {
  const { useCycleStore } = await import("#/entities/cycle/model/store/cycle.js");
  const state = useCycleStore();
  const first = await testDatabase(t);
  const empty = first.image();
  await seedRecords(CycleBoundary, { 1: boundary });
  await saveConfig({ cycle: { period: 6 } });
  const populated = first.image(), good = state.log;

  first.files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(database.refresh());
  assert.equal(state.log, good);
  delete first.files[DATABASE];
  await assert.rejects(database.refresh(), /missing/);
  assert.equal(state.log, good);
  first.files[DATABASE] = empty;
  await database.refresh();
  assert.deepEqual(state.log, []);

  const started = Promise.withResolvers(), release = Promise.withResolvers();
  first.app.vault.readBinary = () => { started.resolve(); return release.promise; };
  const pending = database.refresh();
  await started.promise;
  first.plugin.unload();
  assert.equal(state.log, null);
  const reopening = testDatabase(t, first);
  release.resolve(populated);
  await pending;
  await reopening;
  assert.equal(useCycleStore(), state);
  assert.deepEqual(state.log, []);
  assert.equal(state.period, 8);
  first.files[DATABASE] = populated;
  await database.refresh();
  assert.deepEqual(state.log, [{ id: 1, ...boundary }]);
  assert.equal(state.period, 6);
});

test("a broken stored configuration keeps active settings until a valid replacement", async t => {
  const { image, files } = await testDatabase(t);
  const empty = image();
  await saveConfig({ theme: "gothic", cycle: { period: 5 } });
  const previous = settingsStore.cycle;
  const db = new (await initSqlJs()).Database(new Uint8Array(image()));
  try {
    writePreferences({ orm: drizzle(db) }, settings, {
      theme: "da2", cycle: { period: 9 }, areas: [null],
    });
    files[DATABASE] = db.export().buffer;
  } finally { db.close(); }
  await assert.rejects(database.refresh());
  assert.equal(settingsStore.theme, "gothic");
  assert.equal(settingsStore.cycle, previous);
  assert.equal(settingsStore.cycle.period, 5);
  files[DATABASE] = empty;
  await database.refresh();
  assert.equal(settingsStore.theme, "winx");
  assert.equal(settingsStore.cycle.period, 8);
});
