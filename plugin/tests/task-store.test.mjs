import { setMaster } from "./stubs/task-data.mjs";
import { Task, taskStore } from "#/entities/task/index.js";
import { projectStore, Stage } from "#/entities/project/index.js";
import { afterEach, test } from "node:test";
import { Component } from "obsidian";
import assert from "node:assert/strict";
import { parseNote } from "#/shared/lib/noteLines.js";
import { app, setApp } from "#/shared/host/index.js";
import { vaultSync } from "#/shared/vault/index.js";

const P = "00 System/Data/Tasks/Master.md", J = "00 System/Data/Tasks/tasks.json";

test("parseNote: the list items of a note: tasks (status, text, line) and plain lines (no status)", () => {
  const items = parseNote(P, "# Tasks\n\n- [ ] #area/body walk 📅 2026-11-04\n- [x] tea ✅ 2026-11-03\n- [-] skipped\nnot a list\n- a plain line\n* [ ] not ours");
  assert.deepEqual(items.map(i => [i.line, i.status, i.text]), [
    [2, " ", "#area/body walk 📅 2026-11-04"], [3, "x", "tea ✅ 2026-11-03"], [4, "-", "skipped"], [6, null, "a plain line"],
  ]);
  assert.ok(items.every(i => i.path === P && i.parent === undefined));
});

test("parseNote: an indented item has its parent's line; a blank or plain line ends the nesting", () => {
  const items = parseNote(P, "- [ ] plan\n  - [ ] step\n    - note\n  - [ ] step 2\n- [ ] other\n\n  - [ ] orphan");
  assert.deepEqual(items.map(i => [i.line, i.parent]), [[0, undefined], [1, 0], [2, 1], [3, 0], [4, undefined], [6, undefined]]);
});

// a vault in memory: the Tasks folder's notes, their reads, and the events a listener gets
const vault = (files, ready = true) => {
  const events = {}, layout = [];
  const app = {
    metadataCache: { on: (name, fn) => { (events[name] ??= []).push(fn); return { name }; } },
    vault: {
      getFileByPath: p => p in files ? { path: p, extension: p.split(".").pop() } : null,
      cachedRead: async f => files[f.path],
      on: (name, fn) => { (events[name] ??= []).push(fn); return { name }; },
    },
    workspace: { onLayoutReady: fn => ready ? fn() : layout.push(fn) },
  };

  setApp(app);
  const fire = (name, path) => events[name].forEach(fn => fn({ path }));
  return { files, fire, layout, app };
};
let activePlugin;
const plugin = () => {
  activePlugin = new Component();
  activePlugin.app = app;
  return activePlugin;
};
afterEach(() => { activePlugin?.unload(); activePlugin = null; });
const settle = () => new Promise(r => setTimeout(r, 5));

test("the store reads Master.md and tasks.json once the layout is ready: tasks with their records, the pool and readiness", async () => {
  const { layout } = vault({
    [P]: "- [ ] t1 [due:: 2026-11-09]\n- [x] t2\n- [ ] t9",
    [J]: JSON.stringify({ t1: { name: "a" }, t2: { name: "b" }, t3: { name: "pick me", pool: true } }),
    "00 System/Data/Tasks/Pool.md": "- old pool line", "00 System/Data/Tasks/Master (old).md": "- [ ] old",
  }, false);
  vaultSync.start(plugin());
  assert.equal(taskStore.ready, false);
  layout.forEach(fn => fn()); await settle();
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(t => [t.src.text, t.rec?.name ?? null]), [["t1 [due:: 2026-11-09]", "a"], ["t2", "b"], ["t9", null]]);
  assert.equal(taskStore.records.get("t3").name, "pick me");
  assert.ok(taskStore.tasks.every(t => t instanceof Task));
  assert.ok(taskStore.pool.every(t => t instanceof Task));
  assert.deepEqual(taskStore.pool.map(t => t.src), [{ id: "t3", pool: true, rec: taskStore.records.get("t3"), path: J }]);
});

test("at a start the cache's first \"resolved\" is enough: onLayoutReady may never call back", async () => {
  const { fire } = vault({ [P]: "- [ ] a" }, false);
  vaultSync.start(plugin());
  fire("resolved"); await settle();
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(t => t.text), ["a"]);
});

test("Master.md or tasks.json saved, made, deleted or renamed: the tasks refresh; another note of the folder: nothing", async () => {
  const { files, fire } = vault({ [P]: "- [ ] t1", [J]: "{}" });
  vaultSync.start(plugin()); await settle();
  const name = () => taskStore.tasks.map(t => t.rec?.name ?? t.text);
  files[P] = "- [ ] t1\n- [ ] t2"; fire("modify", P); await settle();
  assert.deepEqual(name(), ["t1", "t2"]);
  files[J] = JSON.stringify({ t2: { name: "b" } }); fire("modify", J); await settle();
  assert.deepEqual(name(), ["t1", "b"]);
  const before = taskStore.tasks;
  fire("modify", "Notes/other.md"); await settle();
  files["00 System/Data/Tasks/More.md"] = "- [ ] c"; fire("create", "00 System/Data/Tasks/More.md"); await settle();
  assert.equal(taskStore.tasks, before);
  assert.deepEqual(name(), ["t1", "b"]);
  delete files[P]; fire("delete", P); await settle();
  assert.deepEqual(taskStore.tasks, []);
  files[P] = "- [ ] t2"; fire("rename", P); await settle();
  assert.deepEqual(name(), ["b"]);
});

test("a tasks.json that isn't JSON: the records stay as they were, an error is logged", async () => {
  const { files, fire } = vault({ [P]: "- [ ] t1", [J]: JSON.stringify({ t1: { name: "a" } }) });
  vaultSync.start(plugin()); await settle();
  const error = console.error, logged = [];
  console.error = (...a) => logged.push(a);
  files[J] = "{ half"; fire("modify", J); await settle();
  console.error = error;
  assert.equal(taskStore.tasks[0].rec.name, "a");
  assert.equal(logged.length, 1);
});

test("removing tasks.json keeps Master.md occurrences, and restoring it reattaches their records", async () => {
  const { files, fire } = vault({ [P]: "- [ ] t1", [J]: '{"t1":{"name":"Walk","pool":true}}' });
  vaultSync.start(plugin()); await settle();
  delete files[J]; fire("delete", J); await settle();
  assert.equal(taskStore.records.size, 0);
  assert.deepEqual(taskStore.pool, []);
  assert.deepEqual(taskStore.tasks.map(task => [task.id, task.rec]), [["t1", null]]);

  files[J] = '{"t1":{"name":"Restored"}}'; fire("create", J); await settle();
  assert.equal(taskStore.tasks[0].name, "Restored");
  assert.equal(taskStore.tasks[0].rec, taskStore.records.get("t1"));
});

test("tasks.json supplies the same pool items before Master.md exists and after it is deleted", async () => {
  const { files, fire } = vault({ [J]: '{"t1":{"name":"Walk","pool":true}}' });
  vaultSync.start(plugin()); await settle();
  assert.deepEqual(taskStore.tasks, []);
  assert.deepEqual(taskStore.pool.map(task => task.name), ["Walk"]);
  const pool = taskStore.pool;

  files[P] = "- [ ] t1"; fire("create", P); await settle();
  assert.equal(taskStore.tasks[0].name, "Walk");
  assert.equal(taskStore.pool, pool);
  delete files[P]; fire("delete", P); await settle();
  assert.deepEqual(taskStore.tasks, []);
  assert.equal(taskStore.pool, pool);
  assert.equal(taskStore.records.get("t1").name, "Walk");
});

test("parseNote: a task inside a code block or an HTML comment is an example, not a task", () => {
  const text = "- [ ] a\n```\n- [x] b #hard\n```\n<!--\n- [ ] c\n-->\n- [ ] d <!-- e -->";
  assert.deepEqual(parseNote(P, text).map(i => i.text), ["a", "d <!-- e -->"]);
});

test("a read that fails at the start: the next \"resolved\" reads again (ready stays false till then)", async () => {
  const { fire, app } = vault({ [P]: "- [ ] a" }, false);
  const read = app.vault.cachedRead;
  app.vault.cachedRead = async () => { throw new Error("gone"); };
  vaultSync.start(plugin());
  const error = console.error;
  console.error = () => {};
  fire("resolved"); await settle();
  console.error = error;
  assert.equal(taskStore.ready, false);
  app.vault.cachedRead = read;
  fire("resolved"); await settle();
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(t => t.text), ["a"]);
});

test("a note deleted while its read is still on the way: the late read is dropped, not put back", async () => {
  const { files, fire, app } = vault({ [P]: "- [ ] a" });
  vaultSync.start(plugin()); await settle();
  let release;
  app.vault.cachedRead = f => f.path === P
    ? new Promise(r => { release = () => r("- [ ] c"); }) : Promise.resolve(files[f.path]);
  files[P] = "- [ ] c"; fire("modify", P); await settle();
  delete files[P]; fire("delete", P); await settle();
  release(); await settle();
  assert.deepEqual(taskStore.tasks, []);
});

test("a note deleted and made again while its old read is on the way: the old read lands last, the new text stays", async () => {
  const { files, fire, app } = vault({});
  vaultSync.start(plugin()); await settle();
  let release;
  app.vault.cachedRead = f => release ? Promise.resolve(files[f.path])
    : new Promise(r => { release = () => r("- [ ] old"); });
  files[P] = "- [ ] old"; fire("create", P); await settle();
  delete files[P]; fire("delete", P); await settle();
  files[P] = "- [ ] new"; fire("create", P); await settle();
  release(); await settle();
  assert.deepEqual(taskStore.tasks.map(t => t.text), ["new"]);
});

test("parseNote: a ~~~ block and an indented fence are examples too", () => {
  const text = "- [ ] a\n~~~\n- [x] b\n~~~\n  ```\n- [x] c\n  ```\n- [ ] d";
  assert.deepEqual(parseNote(P, text).map(i => i.text), ["a", "d"]);
});

test("a note deleted while the first read is on the way: it doesn't come back", async () => {
  const { files, fire, app, layout } = vault({ [P]: "- [ ] a" }, false);
  let release;

  app.vault.cachedRead = f => f.path === P
    ? new Promise(r => { release = () => r("- [ ] a"); }) : Promise.resolve(files[f.path]);
  vaultSync.start(plugin());
  layout.forEach(fn => fn()); await settle();
  delete files[P]; fire("delete", P); await settle();
  release(); await settle();
  assert.deepEqual(taskStore.tasks, []);
});

test("turned on in an open Obsidian: a first read that fails is tried again at the next \"resolved\"", async () => {
  const { fire, app } = vault({ [P]: "- [ ] a" });
  const read = app.vault.cachedRead, error = console.error;

  app.workspace.layoutReady = true;
  app.vault.cachedRead = async () => { throw new Error("gone"); };
  console.error = () => {};
  vaultSync.start(plugin()); await settle();
  console.error = error;
  assert.equal(taskStore.ready, false);
  app.vault.cachedRead = read;
  fire("resolved"); await settle();
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(t => t.text), ["a"]);
});

const PJ = "00 System/Data/Projects/projects.json";
const stage = tasks => ({ p: { name: "Tea garden", stages: [{ name: "A", tasks }] } });

test("the store reads projects.json: projects in file order, inProject holds every stage's ids", async () => {
  vault({
    [PJ]: JSON.stringify({
      p1: { name: "Tea garden", stages: [{ name: "A", tasks: ["t1", "t2"] }] },
      p2: { name: "Shelf", stages: [{ name: "B", tasks: ["t2", "t3"] }] },
    }),
  });
  vaultSync.start(plugin()); await settle();
  assert.deepEqual([...projectStore.projects.keys()], ["p1", "p2"]);
  assert.deepEqual([...projectStore.inProject], ["t1", "t2", "t3"]);
});

test("stageTasks: an open line is open, a done line with no open line is done, a skipped-only or missing id is left out", () => {
  vault({});
  setMaster("- [ ] t1\n- [x] t2\n- [-] t3");
  const got = new Stage({ name: "A", tasks: ["t1", "t2", "t3", "t9"] }).entries(Stage.index(taskStore.tasks));
  assert.deepEqual(got.map(s => [s.id, s.done]), [["t1", false], ["t2", true]]);
});

test("stageTasks: a done 🔁 copy and its open next copy: open", () => {
  vault({});
  setMaster("- [x] t4 [repeat:: every day when done] ✅ 2026-11-10\n- [ ] t4 [repeat:: every day when done] [due:: 2026-11-12]");
  const got = new Stage({ name: "A", tasks: ["t4", "t4"] }).entries(Stage.index(taskStore.tasks));
  assert.equal(got.length, 1);
  assert.equal(got[0].done, false);
  assert.equal(got[0].t.status, " ");
});

test("projects.json that isn't JSON leaves the projects as they were; a deleted one empties them", async () => {
  const { files, fire } = vault({ [PJ]: JSON.stringify(stage(["t1"])) });
  vaultSync.start(plugin()); await settle();
  const error = console.error;
  console.error = () => {};
  files[PJ] = "{ half"; fire("modify", PJ); await settle();
  console.error = error;
  assert.deepEqual([...projectStore.projects.keys()], ["p"]);
  assert.deepEqual([...projectStore.inProject], ["t1"]);
  delete files[PJ]; fire("delete", PJ); await settle();
  assert.equal(projectStore.projects, null);
  assert.equal(projectStore.inProject.size, 0);
});

test("a project without stages, or a stage without tasks: projects and inProject agree", async () => {
  vault({ [PJ]: JSON.stringify({ p1: { name: "x" }, p2: { name: "y", stages: [{ name: "A" }, { name: "B", tasks: ["t1"] }] } }) });
  vaultSync.start(plugin()); await settle();
  assert.deepEqual([...projectStore.projects.keys()], ["p1", "p2"]);
  assert.deepEqual([...projectStore.inProject], ["t1"]);
  assert.deepEqual(new Stage({ name: "A" }).entries(new Map()), []);
});

test("invalid projects preserve both the last good records and the stage membership", async t => {
  const { files, fire } = vault({ [PJ]: JSON.stringify(stage(["t1"])) });
  vaultSync.start(plugin()); await settle();
  const { projects, inProject } = projectStore;
  const errors = t.mock.method(console, "error", () => {});
  for (const invalid of [{ p1: null }, { p1: { stages: "broken" } }]) {
    files[PJ] = JSON.stringify(invalid); fire("modify", PJ); await settle();
    assert.equal(projectStore.projects, projects);
    assert.equal(projectStore.inProject, inProject);
  }
  assert.equal(errors.mock.callCount(), 2);
  assert.ok(projectStore.inProject.has("t1"));
});

test("a tasks.json with a null record preserves records, task occurrences and pool", async t => {
  const { files, fire } = vault({ [P]: "- [ ] t1", [J]: '{"t1":{"name":"a","pool":true}}' });
  vaultSync.start(plugin()); await settle();
  const { records, tasks, pool } = taskStore;
  const errors = t.mock.method(console, "error", () => {});
  files[J] = '{"replacement":{},"t1":null}'; fire("modify", J); await settle();
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(taskStore.records, records);
  assert.equal(taskStore.tasks, tasks);
  assert.equal(taskStore.pool, pool);
  assert.equal(taskStore.tasks[0].name, "a");
});

test("a journal edit refreshes the journal alone and an invalid record leaves it intact", async t => {
  const { NOTES } = await import("#/shared/config/index.js");
  const { noteStore } = await import("#/pages/projects/index.js");
  const entry = { title: "Seeds", target: { kind: "project", id: "p1" } };
  const { files, fire } = vault({ [NOTES]: "{}" });
  vaultSync.start(plugin()); await settle();
  const tasks = taskStore.tasks, projects = projectStore.projects;
  files[NOTES] = JSON.stringify({ n1: entry }); fire("modify", NOTES); await settle();
  assert.deepEqual(noteStore.notes.get("n1"), entry);
  assert.equal(taskStore.tasks, tasks);
  assert.equal(projectStore.projects, projects);
  const errors = t.mock.method(console, "error", () => {});
  files[NOTES] = '{"n1":null}'; fire("modify", NOTES); await settle();
  assert.equal(errors.mock.callCount(), 1);
  assert.deepEqual(noteStore.notes.get("n1"), entry);
  delete files[NOTES]; fire("delete", NOTES); await settle();
  assert.equal(noteStore.notes, null);
  files[NOTES] = "{}"; fire("create", NOTES); await settle();
  assert.equal(noteStore.notes.size, 0);
});

test("cycle and weight follow JSON events and the configured period", async () => {
  const { CYCLE_JSON, WEIGHT_JSON, CONFIG } = await import("#/shared/config/index.js");
  const { CycleLog, useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  const { WeightLog, useWeightStore } = await import("#/entities/weight/index.js");
  const weightStore = useWeightStore();
  const { files, fire, app } = vault({
    [CYCLE_JSON]: JSON.stringify({ c1: { kind: "start", date: "2024-05-04" } }),
    [WEIGHT_JSON]: JSON.stringify({ w1: { date: "2024-05-05", kg: 71 } }),
    [CONFIG]: JSON.stringify({ cycle: { period: 5 } }),
  });
  vaultSync.start(plugin()); await settle();
  assert.equal(new CycleLog(cycleStore.log).on("2024-05-05", cycleStore.period).period, 5);
  assert.deepEqual(new WeightLog(weightStore.entries).last, { date: "2024-05-05", kg: 71 });
  const previous = cycleStore.log, reads = [];
  const read = app.vault.cachedRead;
  app.vault.cachedRead = file => { reads.push(file.path); return read(file); };
  files[CONFIG] = "{}"; fire("modify", CONFIG); await settle();
  assert.equal(cycleStore.period, 8);
  assert.equal(cycleStore.log, previous);
  assert.deepEqual(reads, [CONFIG]);
  files[WEIGHT_JSON] = JSON.stringify({ w1: { date: "2024-05-05", kg: 70 } });
  fire("modify", WEIGHT_JSON); await settle();
  assert.equal(new WeightLog(weightStore.entries).last.kg, 70);
  delete files[CYCLE_JSON]; fire("delete", CYCLE_JSON); await settle();
  assert.equal(cycleStore.log, null);
});

test("Shop follows offers and purchase history independently", async t => {
  const { REWARDS, PURCHASES_JSON } = await import("#/shared/config/index.js");
  const { usePurchaseStore, useRewardStore } = await import("#/entities/shop/index.js");
  const rewardStore = useRewardStore();
  const purchaseStore = usePurchaseStore();
  const { files, fire } = vault({ [REWARDS]: '{"r7":{"name":"Coffee","cost":20}}' });
  vaultSync.start(plugin()); await settle();
  assert.deepEqual(rewardStore.rewards, [{ id: "r7", name: "Coffee", cost: 20 }]);
  assert.equal(purchaseStore.purchases, null);
  const originalOffers = rewardStore.rewards;

  const bought = { date: "2026-11-05", name: "Coffee", price: 20 };
  files[PURCHASES_JSON] = JSON.stringify({ p1: bought });
  fire("create", PURCHASES_JSON); await settle();
  assert.deepEqual(purchaseStore.purchases, [bought]);
  assert.equal(rewardStore.rewards, originalOffers);
  const paid = purchaseStore.purchases;

  const error = t.mock.method(console, "error", () => {});
  files[REWARDS] = '{"r7":null}';
  fire("modify", REWARDS); await settle();
  assert.equal(error.mock.callCount(), 1);
  assert.equal(rewardStore.rewards, originalOffers);

  files[REWARDS] = "{}";
  fire("modify", REWARDS); await settle();
  assert.deepEqual(rewardStore.rewards, []);
  assert.equal(purchaseStore.purchases, paid);
  delete files[PURCHASES_JSON];
  fire("delete", PURCHASES_JSON); await settle();
  assert.equal(purchaseStore.purchases, null);
});
