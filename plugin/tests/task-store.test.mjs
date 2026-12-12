import { seedProjects, seedProjectNotes } from "./stubs/project-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { database } from "#/shared/db/connection.js";
import { DATABASE } from "#/shared/config/paths.js";
import { seedTasks, setMaster } from "./stubs/task-data.mjs";
import { Task, taskDatabase, taskStore } from "#/entities/task/index.js";
import { projectStore, Stage } from "#/entities/project/index.js";
import { test } from "node:test";
import { Component } from "obsidian";
import assert from "node:assert/strict";
import { parseNote } from "#/shared/lib/noteLines.js";
import { startDatabase } from "#/app/database.js";

const P = "00 System/Data/Tasks/Master.md";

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

test("parseNote: a task inside a code block or an HTML comment is an example, not a task", () => {
  const text = "- [ ] a\n```\n- [x] b #hard\n```\n<!--\n- [ ] c\n-->\n- [ ] d <!-- e -->";
  assert.deepEqual(parseNote(P, text).map(i => i.text), ["a", "d <!-- e -->"]);
});

test("parseNote: a ~~~ block and an indented fence are examples too", () => {
  const text = "- [ ] a\n~~~\n- [x] b\n~~~\n  ```\n- [x] c\n  ```\n- [ ] d";
  assert.deepEqual(parseNote(P, text).map(i => i.text), ["a", "d"]);
});

test("opening a saved database publishes matching task definitions, occurrences and Pool", async t => {
  const fixture = await testDatabase(t);
  await seedTasks({ t1: { name: "a" }, t2: { name: "b" }, t3: { name: "pick me", pool: true } },
    "- [ ] t1 [due:: 2026-11-09]\n- [x] t2\n- [ ] t9");
  fixture.plugin.unload();
  assert.equal(taskStore.ready, false);
  await testDatabase(t, fixture);
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(task => [task.src.text, task.rec.name ?? null]),
    [["t1 [due:: 2026-11-09]", "a"], ["t2", "b"], ["t9", null]]);
  assert.ok(taskStore.tasks.every(task => task instanceof Task));
  assert.ok(taskStore.pool[0] instanceof Task);
  assert.deepEqual(taskStore.pool[0].src,
    { id: "t3", pool: true, rec: taskStore.records.get("t3"), path: DATABASE });
});

test("replacement images refresh tasks on vault events and unrelated notes leave them alone", async t => {
  const { app, files, plugin, image } = await testDatabase(t);
  await seedTasks({ t1: { name: "Walk", pool: true } });
  const poolOnly = image();
  await seedTasks({}, "- [ ] t1");
  const withCopy = image();
  plugin.unload();

  const events = new Map();
  app.vault.on = (name, handler) => {
    events.set(name, handler);
    return { off() { events.delete(name); } };
  };
  const opening = new Component();
  opening.app = app;
  t.after(() => opening.unload());
  await startDatabase(opening);
  const before = taskStore.tasks;
  events.get("modify")({ path: "Notes/other.md" });
  await database.read(() => {});
  assert.equal(taskStore.tasks, before);

  files[DATABASE] = poolOnly;
  events.get("modify")({ path: DATABASE });
  await database.read(() => {});
  assert.deepEqual(taskStore.tasks, []);
  assert.deepEqual(taskStore.pool.map(task => task.name), ["Walk"]);
  files[DATABASE] = withCopy;
  events.get("rename")({ path: DATABASE }, "incoming.sqlite");
  await database.read(() => {});
  assert.equal(taskStore.tasks[0].rec, taskStore.records.get("t1"));
  assert.equal(taskStore.tasks[0].name, "Walk");
});

test("missing and invalid database images keep the last snapshot; a restored image refreshes it", async t => {
  const { files, image } = await testDatabase(t);
  const empty = image();
  await seedTasks({ t1: { name: "Walk", pool: true } }, "- [ ] t1");
  const { records, tasks, pool } = taskStore;
  delete files[DATABASE];
  await assert.rejects(database.refresh(), /missing/);
  files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(database.refresh());
  assert.equal(taskStore.records, records);
  assert.equal(taskStore.tasks, tasks);
  assert.equal(taskStore.pool, pool);
  files[DATABASE] = empty;
  await database.refresh();
  assert.deepEqual(taskStore.tasks, []);
  assert.deepEqual(taskStore.pool, []);
});

test("reopening after a failed initial read makes tasks ready when the original file is available", async t => {
  const fixture = await testDatabase(t);
  await seedTasks({}, "- [ ] Walk");
  const original = fixture.image();
  fixture.plugin.unload();
  fixture.files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(testDatabase(t, fixture));
  assert.equal(taskStore.ready, false);
  fixture.files[DATABASE] = original;
  await testDatabase(t, fixture);
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.tasks.map(task => task.name), ["Walk"]);
});

test("a queued replacement after a delayed read keeps the newest task snapshot", async t => {
  const { app, files, image } = await testDatabase(t);
  const empty = image();
  await seedTasks({}, "- [ ] Latest");
  const latest = image();
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const read = app.vault.readBinary;
  app.vault.readBinary = () => {
    app.vault.readBinary = read;
    entered.resolve();
    return release.promise;
  };
  files[DATABASE] = empty;
  const first = database.refresh();
  await entered.promise;
  files[DATABASE] = latest;
  const next = database.refresh();
  release.resolve(empty);
  await Promise.all([first, next]);
  assert.deepEqual(taskStore.tasks.map(task => task.name), ["Latest"]);
});

const stage = tasks => ({ p: { name: "Tea garden", stages: [{ id: "st1", name: "A", tasks }] } });

test("projects keep insertion order and membership across all stages", async t => {
  await testDatabase(t);
  await seedProjects({
    p1: { name: "Tea garden", stages: [{ id: "st1", name: "A", tasks: ["t1", "t2"] }] },
    p2: { name: "Shelf", stages: [{ id: "st2", name: "B", tasks: ["t2", "t3"] }] },
  });
  assert.deepEqual([...projectStore.projects.keys()], ["p1", "p2"]);
  assert.deepEqual([...projectStore.inProject], ["t1", "t2", "t3"]);
});

test("stageTasks: an open line is open, a done line with no open line is done, a skipped-only or missing id is left out", () => {
  setMaster("- [ ] t1\n- [x] t2\n- [-] t3");
  const got = new Stage({ name: "A", tasks: ["t1", "t2", "t3", "t9"] }).entries(Stage.index(taskStore.tasks));
  assert.deepEqual(got.map(s => [s.id, s.done]), [["t1", false], ["t2", true]]);
});

test("stageTasks: a done 🔁 copy and its open next copy: open", () => {
  setMaster("- [x] t4 [repeat:: every day when done] ✅ 2026-11-10\n- [ ] t4 [repeat:: every day when done] [due:: 2026-11-12]");
  const got = new Stage({ name: "A", tasks: ["t4", "t4"] }).entries(Stage.index(taskStore.tasks));
  assert.equal(got.length, 1);
  assert.equal(got[0].done, false);
  assert.equal(got[0].t.status, " ");
});

test("an invalid database replacement keeps projects until unload", async t => {
  const { files, plugin } = await testDatabase(t);
  await seedProjects(stage(["t1"]));
  files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(database.refresh());
  assert.deepEqual([...projectStore.projects.keys()], ["p"]);
  assert.deepEqual([...projectStore.inProject], ["t1"]);
  plugin.unload();
  assert.equal(projectStore.projects, null);
  assert.equal(projectStore.inProject.size, 0);
});

test("a project without stages, or a stage without tasks: projects and inProject agree", async t => {
  await testDatabase(t);
  await seedProjects({ p1: { name: "x" }, p2: { name: "y", stages: [
    { id: "st1", name: "A" }, { id: "st2", name: "B", tasks: ["t1"] }] } });
  assert.deepEqual([...projectStore.projects.keys()], ["p1", "p2"]);
  assert.deepEqual([...projectStore.inProject], ["t1"]);
  assert.deepEqual(new Stage({ name: "A" }).entries(new Map()), []);
});

test("invalid project writes preserve the last records and stage memberships", async t => {
  await testDatabase(t);
  await seedProjects(stage(["t1"]));
  const { projects, inProject } = projectStore;
  for (const invalid of [{ p1: null }, { p1: { name: "Bad", stages: "broken" } }]) {
    await assert.rejects(seedProjects(invalid));
    assert.equal(projectStore.projects, projects);
    assert.equal(projectStore.inProject, inProject);
  }
  assert.ok(projectStore.inProject.has("t1"));
});

test("a rejected definition change keeps occurrences and Pool on the same saved snapshot", async t => {
  await testDatabase(t);
  await seedTasks({ t1: { name: "Walk", pool: true } }, "- [ ] t1");
  const { records, tasks, pool } = taskStore;
  await assert.rejects(taskDatabase.write(tables => {
    tables.setRecord("t1", { name: "Changed", subtasks: ["unknown"] });
    return true;
  }));
  assert.equal(taskStore.records, records);
  assert.equal(taskStore.tasks, tasks);
  assert.equal(taskStore.pool, pool);
  assert.equal(taskStore.tasks[0].name, "Walk");
});

test("a journal edit refreshes its store alone, preserving the last valid entries on error", async t => {
  const { noteStore } = await import("#/pages/projects/index.js");
  const { plugin } = await testDatabase(t);
  const entry = { title: "Seeds", owner: null, target: { kind: "project", id: "p1" } };
  const tasks = taskStore.tasks, projects = projectStore.projects;
  await seedProjectNotes({ n1: entry });
  assert.deepEqual(noteStore.notes.get("n1"), entry);
  assert.equal(taskStore.tasks, tasks);
  assert.equal(projectStore.projects, projects);
  await assert.rejects(seedProjectNotes({ n1: null }));
  assert.deepEqual(noteStore.notes.get("n1"), entry);
  await seedProjectNotes({});
  assert.equal(noteStore.notes.size, 0);
  plugin.unload();
  assert.equal(noteStore.notes, null);
});

test("cycle follows boundary writes and period changes independently", async t => {
  const { saveConfig } = await import("#/shared/config/index.js");
  const { cycles } = await import("#/entities/cycle/model/repository/cycle.js");
  const { CycleLog, useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  const { plugin } = await testDatabase(t);
  await cycles.add({ kind: "start", date: "2024-05-04" }, "c");
  await saveConfig({ cycle: { period: 5 } });
  assert.equal(new CycleLog(cycleStore.log).on("2024-05-05", cycleStore.period).period, 5);
  const previous = cycleStore.log;
  await saveConfig({ cycle: { period: 8 } });
  assert.equal(cycleStore.period, 8);
  assert.equal(cycleStore.log, previous);
  plugin.unload();
  assert.equal(cycleStore.log, null);
});

test("Shop follows offers and purchase history independently", async t => {
  const { purchases } = await import("#/entities/shop/model/repository/purchases.js");
  const { rewards } = await import("#/entities/shop/model/repository/rewards.js");
  const { usePurchaseStore, useRewardStore } = await import("#/entities/shop/index.js");
  const rewardStore = useRewardStore(), purchaseStore = usePurchaseStore();
  const { plugin } = await testDatabase(t);
  await rewards.edit(() => ({ r7: { name: "Coffee", cost: 20 } }));
  assert.deepEqual(rewardStore.rewards, [{ id: "r7", name: "Coffee", cost: 20 }]);
  assert.deepEqual(purchaseStore.purchases, []);
  const originalOffers = rewardStore.rewards;
  const bought = { date: "2026-11-05", name: "Coffee", price: 20 };
  await purchases.add(bought, "p");
  assert.deepEqual(purchaseStore.purchases, [bought]);
  assert.equal(rewardStore.rewards, originalOffers);
  const paid = purchaseStore.purchases;
  await assert.rejects(rewards.edit(() => ({ r7: { cost: 10 } })));
  assert.equal(rewardStore.rewards, originalOffers);
  await rewards.remove("r7");
  assert.deepEqual(rewardStore.rewards, []);
  assert.equal(purchaseStore.purchases, paid);
  plugin.unload();
  assert.equal(purchaseStore.purchases, null);
});
