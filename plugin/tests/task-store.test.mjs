import { seedRecords } from "./stubs/records.mjs";
import { seedProjects, seedProjectNotes } from "./stubs/project-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { database } from "#/shared/db/connection.js";
import { DATABASE } from "#/shared/config/paths.js";
import { seedTasks, setMaster } from "./stubs/task-data.mjs";
import { Task, TaskOccurrence, TaskOperations, useTaskStore } from "#/entities/task/index.js";
import { useProjectStore, Stage } from "#/entities/project/index.js";
import { test } from "node:test";
import { Component } from "obsidian";
import assert from "node:assert/strict";
import { parseNote } from "./stubs/noteLines.mjs";
import { startDatabase } from "#/app/database.js";

const taskStore = useTaskStore();
const projectStore = useProjectStore();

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
  await seedTasks({ 1: { name: "a" }, 2: { name: "b" }, 3: { name: "pick me", pool: true } },
    "- [ ] 1 [due:: 2026-11-09]\n- [x] 2\n- [ ] 9");
  fixture.plugin.unload();
  assert.equal(taskStore.ready, false);
  await testDatabase(t, fixture);
  assert.equal(taskStore.ready, true);
  assert.deepEqual(taskStore.occurrences.map(task => [task.taskId, task.date, task.task.name]),
    [[1, "2026-11-09", "a"], [2, null, "b"]]);
  assert.deepEqual(taskStore.catalog.map(task => task.id), [1, 2, 3, 9]);
  assert.ok(taskStore.occurrences.every(task => task instanceof TaskOccurrence && task.task instanceof Task));
  assert.ok(taskStore.pool[0] instanceof Task);
  assert.equal(taskStore.pool[0].id, 3);
  assert.deepEqual(taskStore.pool[0].record, taskStore.records.get(3));
});

test("replacement images refresh tasks on vault events and unrelated notes leave them alone", async t => {
  const { app, files, plugin, image } = await testDatabase(t);
  await seedTasks({ 1: { name: "Walk", pool: true } });
  const poolOnly = image();
  await seedTasks({}, "- [ ] 1 [due:: 2026-11-09]");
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
  const before = taskStore.occurrences;
  events.get("modify")({ path: "Notes/other.md" });
  await database.read(() => {});
  assert.equal(taskStore.occurrences, before);

  files[DATABASE] = poolOnly;
  events.get("modify")({ path: DATABASE });
  await database.read(() => {});
  assert.deepEqual(taskStore.occurrences, []);
  assert.deepEqual(taskStore.pool.map(task => task.name), ["Walk"]);
  files[DATABASE] = withCopy;
  events.get("rename")({ path: DATABASE }, "incoming.sqlite");
  await database.read(() => {});
  assert.equal(taskStore.occurrences[0].task.record, taskStore.records.get(1));
  assert.equal(taskStore.occurrences[0].task.name, "Walk");
});

test("missing and invalid database images keep the last snapshot; a restored image refreshes it", async t => {
  const { files, image } = await testDatabase(t);
  const empty = image();
  await seedTasks({ 1: { name: "Walk", pool: true } }, "- [ ] 1 [due:: 2026-11-09]");
  const { records, occurrences: tasks, pool } = taskStore;
  delete files[DATABASE];
  await assert.rejects(database.refresh(), /missing/);
  files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(database.refresh());
  assert.equal(taskStore.records, records);
  assert.equal(taskStore.occurrences, tasks);
  assert.equal(taskStore.pool, pool);
  files[DATABASE] = empty;
  await database.refresh();
  assert.deepEqual(taskStore.occurrences, []);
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
  assert.deepEqual(taskStore.catalog.map(task => task.name), ["Walk"]);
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
  assert.deepEqual(taskStore.catalog.map(task => task.name), ["Latest"]);
});

const stage = tasks => ({ 1: { name: "Tea garden", stages: [{ id: 1, name: "A", tasks }] } });

test("projects keep insertion order and membership across all stages", async t => {
  await testDatabase(t);
  await seedTasks({ 1: {}, 2: {}, 3: {} });
  await seedProjects({
    1: { name: "Tea garden", stages: [{ id: 1, name: "A", tasks: [1, 2] }] },
    2: { name: "Shelf", stages: [{ id: 2, name: "B", tasks: [2, 3] }] },
  });
  assert.deepEqual([...projectStore.projects.keys()], [1, 2]);
  assert.deepEqual([...projectStore.inProject], [1, 2, 3]);
});

test("stageTasks: an open line is open, a done line with no open line is done, a skipped-only or missing id is left out", () => {
  setMaster("- [ ] 1\n- [x] 2\n- [-] 3");
  const got = new Stage({ name: "A", tasks: [1, 2, 3, 9] }).entries(Stage.index(taskStore.occurrences));
  assert.deepEqual(got.map(s => [s.id, s.done]), [[1, false], [2, true]]);
});

test("stageTasks: a done 🔁 copy and its open next copy: open", () => {
  setMaster("- [x] 4 [repeat:: every day when done] ✅ 2026-11-10\n- [ ] 4 [repeat:: every day when done] [due:: 2026-11-12]");
  const got = new Stage({ name: "A", tasks: [4, 4] }).entries(Stage.index(taskStore.occurrences));
  assert.equal(got.length, 1);
  assert.equal(got[0].done, false);
  assert.equal(got[0].t.isOpen, true);
});

test("an invalid database replacement keeps projects until unload", async t => {
  const { files, plugin } = await testDatabase(t);
  await seedTasks({ 1: {} });
  await seedProjects(stage([1]));
  files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(database.refresh());
  assert.deepEqual([...projectStore.projects.keys()], [1]);
  assert.deepEqual([...projectStore.inProject], [1]);
  plugin.unload();
  assert.equal(projectStore.projects, null);
  assert.equal(projectStore.inProject.size, 0);
});

test("a project without stages, or a stage without tasks: projects and inProject agree", async t => {
  await testDatabase(t);
  await seedTasks({ 1: {} });
  await seedProjects({ 1: { name: "x" }, 2: { name: "y", stages: [
    { id: 1, name: "A" }, { id: 2, name: "B", tasks: [1] }] } });
  assert.deepEqual([...projectStore.projects.keys()], [1, 2]);
  assert.deepEqual([...projectStore.inProject], [1]);
  assert.deepEqual(new Stage({ name: "A" }).entries(new Map()), []);
});

test("invalid project writes preserve the last records and stage memberships", async t => {
  await testDatabase(t);
  await seedTasks({ 1: {} });
  await seedProjects(stage([1]));
  const { projects, inProject } = projectStore;
  for (const invalid of [{ 1: null }, { 1: { name: "Bad", stages: "broken" } }]) {
    await assert.rejects(seedProjects(invalid));
    assert.equal(projectStore.projects, projects);
    assert.equal(projectStore.inProject, inProject);
  }
  assert.ok(projectStore.inProject.has(1));
});

test("a rejected definition change keeps occurrences and Pool on the same saved snapshot", async t => {
  await testDatabase(t);
  await seedTasks({ 1: { name: "Walk", pool: true } }, "- [ ] 1 [due:: 2026-11-09]");
  const { records, occurrences: tasks, pool } = taskStore;
  const { Notice } = await import("obsidian");
  Notice.last = "";
  const saved = await TaskOperations.transaction(tables =>
    tables.saveRecords({ 1: { name: "Changed", subtasks: [9999] } }));
  assert.equal(saved, false);
  assert.match(Notice.last, /Check the subtasks/);
  assert.equal(taskStore.records, records);
  assert.equal(taskStore.occurrences, tasks);
  assert.equal(taskStore.pool, pool);
  assert.equal(taskStore.occurrences[0].task.name, "Walk");
});

test("a journal edit refreshes its store alone, preserving the last valid entries on error", async t => {
  const { useNoteStore } = await import("#/pages/projects/index.js");
  const noteStore = useNoteStore();
  const { plugin } = await testDatabase(t);
  await seedProjects({ 1: { name: "Garden" } });
  const project = { kind: "project", id: 1 };
  const entry = { title: "Seeds", owner: project, target: project, at: "2026-12-18T09:00" };
  const tasks = taskStore.occurrences, projects = projectStore.projects;
  await seedProjectNotes({ 1: entry });
  assert.deepEqual(noteStore.notes.get(1), { id: 1, ...entry });
  assert.equal(taskStore.occurrences, tasks);
  assert.equal(projectStore.projects, projects);
  await assert.rejects(seedProjectNotes({ 1: null }));
  assert.deepEqual(noteStore.notes.get(1), { id: 1, ...entry });
  await seedProjectNotes({});
  assert.equal(noteStore.notes.size, 0);
  plugin.unload();
  assert.equal(noteStore.notes, null);
});

test("cycle follows boundary writes and period changes independently", async t => {
  const { saveConfig } = await import("#/shared/config/index.js");
  const { CycleBoundary } = await import("#/entities/cycle/model/cycleBoundary.js");
  const { CycleLog, useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  const { plugin } = await testDatabase(t);
  await seedRecords(CycleBoundary, { 1: { kind: "start", date: "2024-05-04" } });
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
  const { Purchase } = await import("#/entities/shop/model/purchase.js");
  const { Reward } = await import("#/entities/shop/model/reward.js");
  const { useShopStore } = await import("#/entities/shop/index.js");
  const shopStore = useShopStore();
  const { plugin } = await testDatabase(t);
  await seedRecords(Reward, { 7: { name: "Coffee", cost: 20 } });
  assert.deepEqual(shopStore.rewards, [{ id: 7, name: "Coffee", cost: 20 }]);
  assert.deepEqual(shopStore.purchases, []);
  const originalOffers = shopStore.rewards;
  const bought = { date: "2026-11-05", name: "Coffee", price: 20 };
  await seedRecords(Purchase, { 1: bought });
  assert.deepEqual(shopStore.purchases, [{ id: 1, ...bought }]);
  assert.equal(shopStore.rewards, originalOffers);
  const paid = shopStore.purchases;
  await assert.rejects(seedRecords(Reward, { 7: { cost: 10 } }));
  assert.equal(shopStore.rewards, originalOffers);
  await seedRecords(Reward, {});
  assert.deepEqual(shopStore.rewards, []);
  assert.equal(shopStore.purchases, paid);
  plugin.unload();
  assert.equal(shopStore.purchases, null);
});
