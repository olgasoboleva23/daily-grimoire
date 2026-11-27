import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, settle } from "./stubs/vault-events.mjs";
import { settingsStore, CONFIG, CYCLE_JSON } from "#/shared/config/index.js";
import { CycleLog } from "#/entities/cycle/model/cycleLog.js";
import { vaultSync } from "#/shared/vault/vaultSync.js";

test("file listeners subscribe before or after startup, retain good data and unsubscribe independently", async t => {
  const files = { "cycle.json": '{"a":1}', "late.json": '{"b":2}' };
  const { plugin, reads, fire } = fixture(files);
  t.after(() => plugin.unload());
  const first = [], second = [], late = [];
  const off = vaultSync.watchFile({ path: "cycle.json", onChange: value => first.push(value) });
  assert.deepEqual(reads, []);
  vaultSync.start(plugin);
  await settle();
  assert.deepEqual(first, [{ a: 1 }]);
  const otherOff = vaultSync.watchFile({ path: "cycle.json", onChange: value => second.push(value) });
  t.after(vaultSync.watchFile({ path: "late.json", onChange: value => late.push(value) }));
  await settle();
  assert.deepEqual(first, [{ a: 1 }]);
  assert.deepEqual(second, first);
  assert.deepEqual(late, [{ b: 2 }]);
  off();
  const log = t.mock.method(console, "error", () => {});
  files["cycle.json"] = "{";
  fire("modify", "cycle.json"); await settle();
  assert.ok(log.mock.callCount());
  assert.deepEqual(second, [{ a: 1 }]);
  delete files["cycle.json"];
  fire("delete", "cycle.json"); await settle();
  assert.deepEqual(second, [{ a: 1 }, null]);
  assert.equal(first.length, 1);
  otherOff();
  const count = reads.length;
  files["cycle.json"] = "{}";
  fire("create", "cycle.json"); await settle();
  assert.equal(reads.length, count);
  plugin.unload();
  fire("delete", "late.json"); await settle();
  assert.equal(late.length, 1);
});

test("Cycle subscribes after startup and keeps the same log when the period changes", async t => {
  const files = {
    [CYCLE_JSON]: '{"c1":{"kind":"start","date":"2026-10-01"}}',
    [CONFIG]: '{"cycle":{"period":4}}',
  };
  const { plugin, reads, fire } = fixture(files);
  t.after(() => plugin.unload());
  vaultSync.start(plugin);
  await settle();

  const { useCycleStore } = await import("#/entities/cycle/model/store/cycle.js");
  const cycleStore = useCycleStore();
  await settle();
  assert.deepEqual(reads, [CONFIG, CYCLE_JSON]);
  const log = cycleStore.log;
  assert.deepEqual(log, [{ kind: "start", date: "2026-10-01" }]);
  const journal = new CycleLog(cycleStore.log);
  assert.equal(journal.on("2026-10-02", cycleStore.period).period, 4);

  files[CONFIG] = '{"cycle":{"period":6}}';
  fire("modify", CONFIG); await settle();
  assert.equal(cycleStore.log, log);
  assert.equal(journal.on("2026-10-02", cycleStore.period).period, 6);
  assert.deepEqual(reads, [CONFIG, CYCLE_JSON, CONFIG]);
});

test("Cycle follows its repository across plugin reloads and ignores late reads after unload", async t => {
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  assert.equal(useCycleStore(), cycleStore);
  const files = { [CYCLE_JSON]: '{"c1":{"kind":"start","date":"2026-10-01"}}' };
  const first = fixture(files);
  t.after(() => first.plugin.unload());
  vaultSync.start(first.plugin);
  await settle();
  assert.deepEqual(cycleStore.log, [{ kind: "start", date: "2026-10-01" }]);
  const old = cycleStore.log;
  const log = t.mock.method(console, "error", () => {});
  files[CYCLE_JSON] = '{"bad":{"date":"oops"}}';
  first.fire("modify", CYCLE_JSON); await settle();
  assert.equal(cycleStore.log, old);
  assert.equal(log.mock.callCount(), 1);
  let finish;
  first.plugin.app.vault.cachedRead = () => new Promise(resolve => { finish = resolve; });
  first.fire("modify", CYCLE_JSON);
  first.plugin.unload();
  files[CONFIG] = '{"cycle":{"period":6}}';
  first.fire("create", CONFIG);
  await settle();
  assert.equal(cycleStore.log, old);
  files[CYCLE_JSON] = "{}";
  const second = fixture(files);
  t.after(() => second.plugin.unload());
  vaultSync.start(second.plugin);
  await settle();
  const fresh = cycleStore.log;
  finish('{"old":{"kind":"start","date":"2025-01-01"}}'); await settle();
  assert.equal(cycleStore.log, fresh);
  assert.deepEqual(fresh, []);
  assert.equal(cycleStore.period, 6);
  assert.deepEqual(second.reads.sort(), [CONFIG, CYCLE_JSON].sort());
});

test("a broken config keeps the active settings until a valid edit or deletion", async t => {
  const files = { [CONFIG]: '{"theme":"gothic","cycle":{"period":5}}' };
  const { plugin, fire } = fixture(files);
  t.after(() => plugin.unload());
  vaultSync.start(plugin);
  await settle();
  const previous = settingsStore.cycle;
  const log = t.mock.method(console, "error", () => {});
  files[CONFIG] = '{"theme":"da2","cycle":{"period":9},"areas":[null]}';
  fire("modify", CONFIG); await settle();
  assert.equal(log.mock.callCount(), 1);
  assert.equal(settingsStore.theme, "gothic");
  assert.equal(settingsStore.cycle.period, 5);
  assert.equal(settingsStore.cycle, previous);
  delete files[CONFIG];
  fire("delete", CONFIG); await settle();
  assert.equal(settingsStore.theme, "winx");
  assert.equal(settingsStore.cycle.period, 8);
});
