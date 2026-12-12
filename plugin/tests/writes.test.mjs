import { seedTasks } from "./stubs/task-data.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { testDatabase } from "./stubs/database.mjs";
import { seedProjects } from "./stubs/project-data.mjs";
import { purchases } from "#/entities/shop/model/repository/purchases.js";
import { DATABASE, MASTER } from "#/shared/config/paths.js";
import { logPurchase } from "#/features/buy-reward/index.js";
import {
  Task, taskDatabase, archiveTask, editTaskLine, restoreTask, saveRecords, taskFromPool, taskStore,
} from "#/entities/task/index.js";
import { saveNewTask } from "#/features/new-task/index.js";
import { readTaskEdit, saveTaskEdit } from "#/features/edit-task/index.js";
import { makeActions } from "#/pages/calendar/ui/actions.js";
import { deleteTaskLine } from "#/features/edit-task/scenario/deleteTask.js";
import { CalendarData } from "#/pages/calendar/model/calendarData.js";
import { app } from "#/shared/host/index.js";
import { Stage } from "#/entities/project/index.js";

const lines = () => taskStore.masterItems.map(item => item.raw).join("\n");
const definitions = () => Object.fromEntries(taskStore.records);
const replaceLine = line => taskDatabase.write(tables => {
  tables.replace(tables.rows(), [line]);
  return true;
});

async function setup(t, text = "", records = {}, { projects, bought } = {}) {
  globalThis.window = { moment: () => ({ format: () => "2026-11-02" }) };
  const fixture = await testDatabase(t);
  await seedTasks(records, text);
  if (projects) await seedProjects(projects);
  if (bought) await purchases.edit(() => bought);
  return fixture;
}
// done tasks' records: their difficulty is their gold
const RECS = { t1: { difficulty: "medium" }, t2: { difficulty: "easy" }, t3: { difficulty: "epic" } };

test("a purchase is logged only when the gold covers it", async t => {
  await setup(t, "- [x] t1\n- [x] t2\n", RECS, { bought: { p1: { date: "2026-10-01", name: "Tea", price: 3 } } });
  assert.equal(await logPurchase("Coffee", 5), false);   // 5 + 2 earned − 3 spent = 4
  assert.doesNotMatch(JSON.stringify(await purchases.all()), /Coffee/);
  assert.equal(await logPurchase("Candy", 4), true);
  assert.deepEqual((await purchases.all()).p2, { date: "2026-11-02", name: "Candy", price: 4 });
});

test("a new task is inserted first, including in an empty database", async t => {
  await setup(t);
  await saveNewTask("old", PICK, "- [ ] old");
  await saveNewTask("new", PICK, "- [ ] new");
  assert.deepEqual(taskStore.tasks.map(task => task.name), ["new", "old"]);
});

test("archive parks all open copies by ID, preserves history and restores each copy on its own date", async t => {
  const copies = [
    "- [ ] t1 [created:: 2026-10-01] [scheduled:: 2026-12-05]",
    "- [ ] t1 [repeat:: every week on Monday when done] [start:: 2026-12-01] [due:: 2026-12-07]",
  ];
  const history = "- [x] t1 [completion:: 2026-12-01]\n- [-] t1 [cancelled:: 2026-12-02]\n- [ ] t11";
  const records = { t1: { name: "Walk", pool: true, area: "body", variants: ["park", "town"], current_variant: "town" } };
  await setup(t, [...copies, history].join("\n"), records);
  const active = taskStore.tasks[1], pool = taskStore.pool[0];
  assert.equal(await archiveTask(active), true);
  assert.deepEqual(definitions().t1, { ...records.t1, archived: copies });
  assert.equal(lines(), history);
  // Definitions, Pool and occurrences are published together.
  assert.deepEqual(taskStore.tasks.map(t => t.status), ["x", "-", " "]);
  assert.deepEqual([...Stage.index(taskStore.tasks).keys()], ["t11"]);
  assert.equal(taskStore.pool.length, 0);
  const [archived] = taskStore.archived;
  assert.equal(taskStore.archived.length, 1);
  assert.equal(archived.rule, "every week on Monday when done");
  assert.equal(await taskFromPool(pool, "2026-12-08", false, "2026-12-02"), false);
  assert.equal(await restoreTask(archived, ["2026-12-08", null]), true);
  assert.equal(lines(), [
    "- [ ] t1 [created:: 2026-10-01] [due:: 2026-12-08]",
    "- [ ] t1 [repeat:: every week on Monday when done]", history,
  ].join("\n"));
  assert.deepEqual(definitions(), { ...records, t11: {} });
  assert.equal(await restoreTask(archived, null), false);
});

test("restore later returns every copy undated and keeps the recurring copy paused", async t => {
  const copies = [
    "- [ ] t3 [created:: 2026-11-01] [due:: 2026-12-05]",
    "- [ ] t3 [repeat:: every week] [scheduled:: 2026-12-06]",
    "- [ ] t3 [due:: 2026-12-09]",
  ];
  await setup(t, copies.join("\n"), { t3: { name: "Study" } });
  assert.equal(await archiveTask(taskStore.tasks[0]), true);
  assert.equal(await restoreTask(taskStore.archived[0], null), true);
  assert.deepEqual(taskStore.tasks.map(t => [t.id, t.created, t.isPaused, t.date]), [
    ["t3", "2026-11-01", false, null], ["t3", null, true, null], ["t3", null, false, null],
  ]);
});

test("restoring a Pool-only task for later needs no native line; a chosen day adds one copy", async t => {
  const record = { name: "Rest", pool: true };
  for (const day of [null, "2026-12-21"]) {
    await setup(t, "", { t4: record });
    assert.equal(await archiveTask(taskStore.pool[0]), true);
    assert.equal(await restoreTask(taskStore.archived[0], day), true);
    assert.deepEqual(definitions().t4, record);
    assert.equal(lines(), day ? "- [ ] t4 [created:: 2026-11-02] [due:: 2026-12-21]" : "");
  }
});

test("archived history supports deletion without losing its record and rejects reopening from a stale control", async t => {
  const record = { name: "Rest", archived: ["- [ ] t4"] };
  await setup(t, "- [x] t4 [completion:: 2026-11-02]", { t4: record });
  const done = taskStore.tasks[0];
  assert.equal(await editTaskLine(done, line => line.replace("[x]", "[ ]")), false);
  assert.equal(lines(), done.line);
  assert.equal(await deleteTaskLine(done), true);
  assert.deepEqual(definitions().t4, record);
});

test("archive and restore keep occurrences and definitions consistent when SQLite cannot be saved", async t => {
  const line = "- [ ] t1 [repeat:: every day] [due:: 2026-12-04]";
  const record = { name: "Walk" };
  const { io } = await setup(t, line, { t1: record });
  io.failing = 1;
  await assert.rejects(archiveTask(taskStore.tasks[0]), /disk/);
  assert.deepEqual(definitions().t1, record);
  assert.equal(lines(), line);
  assert.equal(await archiveTask(taskStore.tasks[0]), true);
  io.failing = 1;
  await assert.rejects(restoreTask(taskStore.archived[0], null), /disk/);
  assert.deepEqual(definitions().t1.archived, [line]);
  assert.equal(lines(), "");
});

test("saveRecords creates records and merges subsequent patches", async t => {
  await setup(t);
  await saveRecords({ t1: { name: "walk" } });
  assert.deepEqual(definitions(), { t1: { name: "walk" } });
  await saveRecords({ t1: { area: "body" }, t2: { name: "read" } });
  assert.deepEqual(definitions(), { t1: { name: "walk", area: "body" }, t2: { name: "read" } });

});

test("a new id is the biggest one plus one", () => {
  assert.equal(Task.newId(new Map()), "t1");
  assert.equal(Task.newId(new Map([["t2", {}], ["t10", {}]])), "t11");
  assert.equal(Task.newId(new Map([["t2", {}], ["x", {}], ["tea", {}]])), "t3");
});

const PICK = { difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" };

test("editing a task: the picks and the new name go to its record, its dates to its line", async t => {
  const rec = { name: "walk" };
  await setup(t, "- [ ] t1 [due:: 2026-11-03]", { t1: rec });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  const undo = await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(definitions().t1, { ...rec, ...{ difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" }, name: "walk far" });
  assert.equal(lines(), "- [ ] t1 [due:: 2026-11-05]");
  await undo();
  assert.deepEqual(definitions().t1, rec);
  assert.equal(lines(), "- [ ] t1 [due:: 2026-11-03]");
});

test("Undo from an earlier edit preserves a later rename or deletion of the same task", async t => {
  for (const action of ["rename", "delete"]) {
    await setup(t, "- [ ] t1", { t1: { name: "Work" } });
    const task = taskStore.tasks[0];
    const undo = await saveTaskEdit(task, await readTaskEdit(task), PICK, "- [ ] Daily");
    const edited = taskStore.tasks[0];
    if (action === "rename") {
      assert.ok(await saveTaskEdit(edited, await readTaskEdit(edited), PICK, "- [ ] Review"));
    } else {
      assert.ok(await deleteTaskLine(edited));
    }
    assert.equal(await undo(), false);
    assert.equal(definitions().t1?.name, action === "rename" ? "Review" : undefined);
    assert.equal(lines(), action === "rename" ? "- [ ] t1" : "");
  }
});

test("pool membership on an existing task preserves its scheduled and completed occurrences", async t => {
  const log = "- [ ] t1 [due:: 2026-11-20]\n- [x] t1 [completion:: 2026-11-13]";
  await setup(t, log, { t1: { name: "cook soup" } });
  const item = taskStore.tasks[0];
  const edited = "- [ ] cook soup [due:: 2026-11-20]";
  for (const pool of [true, false]) {
    const read = await readTaskEdit(item);
    assert.equal(read.preset.pool, !pool);
    await saveTaskEdit(item, read, { ...read.preset, pool }, edited);
    assert.equal(!!definitions().t1.pool, pool);
    assert.equal(lines(), log);
  }
});

test("renamed to another task's name: the record is renamed, the two ids stay", async t => {
  await setup(t, "- [ ] t1\n- [ ] t2", { t1: { name: "walk" }, t2: { name: "read" } });
  const item = taskStore.tasks[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "- [ ] read");
  assert.equal(definitions().t1.name, "read");
  assert.equal(definitions().t2.name, "read");
  assert.equal(lines(), "- [ ] t1\n- [ ] t2");
});

test("a cancelled Tasks dialog writes nothing", async t => {
  await setup(t, "- [ ] t1", { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "");
  assert.deepEqual(definitions(), { t1: { name: "walk" } });
});

test("the line changed while the dialogs were open: nothing saved, record and line as they were", async t => {
  await setup(t, "- [ ] t1 [due:: 2026-11-03]", { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  await replaceLine("- [x] t1 [due:: 2026-11-03]");
  await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(definitions(), { t1: { name: "walk" } });
  assert.equal(lines(), "- [x] t1 [due:: 2026-11-03]");
});

test("the 🔁 rule changed meanwhile, the date edited: line and record untouched", async t => {
  await setup(t, "- [ ] t1 [repeat:: every day] [due:: 2026-11-03]", { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  const meanwhile = "- [ ] t1 [repeat:: every week] [due:: 2026-11-03]";
  await replaceLine(meanwhile);
  await saveTaskEdit(item, read, PICK, "- [ ] walk [repeat:: every day] [due:: 2026-11-05]");
  assert.equal(lines(), meanwhile);
  assert.deepEqual(definitions(), { t1: { name: "walk" } });
});

test("the line ticked meanwhile, only the picks changed: the record untouched", async t => {
  await setup(t, "- [ ] t1 [due:: 2026-11-03]", { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  await replaceLine("- [x] t1 [due:: 2026-11-03]");
  await saveTaskEdit(item, read, PICK, "- [ ] walk [due:: 2026-11-03]");
  assert.deepEqual(definitions(), { t1: { name: "walk" } });
  assert.equal(lines(), "- [x] t1 [due:: 2026-11-03]");
});

test("a pool item: the window's picks and name go to its record, no line", async t => {
  await setup(t, "- [ ] t2", { t1: { name: "water herbs", pool: true } });
  const item = taskStore.pool[0];
  const read = await readTaskEdit(item);
  assert.equal(read.preset.name, "water herbs");
  await saveTaskEdit(item, read, { ...PICK, name: "feed herbs" }, null);
  assert.deepEqual(definitions().t1, { name: "feed herbs", pool: true, difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" });
  assert.equal(lines(), "- [ ] t2");
});

test("a new task: a new name gets a new id, a past name its old one; the line goes on top", async t => {
  await setup(t, "- [ ] t4 [due:: 2026-11-03]", { t4: { name: "walk" } });
  assert.equal(await saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02] [due:: 2026-11-06]"), "t5");
  assert.equal(lines(), "- [ ] t5 [created:: 2026-11-02] [due:: 2026-11-06]\n- [ ] t4 [due:: 2026-11-03]");
  assert.deepEqual(definitions().t5, { name: "stretch", difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" });
  const beforeWalk = lines();
  let undo;
  assert.equal(await saveNewTask("Walk ", PICK, "- [ ] Walk  [created:: 2026-11-02]", "t4",
    revert => { undo = revert; }), "t4");
  assert.match(lines(), /^- \[ \] t4 \[created:: 2026-11-02\]\n/);
  assert.equal(Object.keys(definitions()).length, 2);
  await undo();
  assert.equal(lines(), beforeWalk);
  assert.deepEqual(definitions().t4, { name: "walk" });
});

test("a past task picked, its words changed in the Tasks dialog: a new task, the past one keeps its name", async t => {
  await setup(t, "- [ ] t4", { t4: { name: "walk" } });
  await saveNewTask("walk", PICK, "- [ ] walk the dog [created:: 2026-11-02]", "t4");
  assert.match(lines(), /^- \[ \] t5 /);
  assert.equal(definitions().t4.name, "walk");
  assert.equal(definitions().t5.name, "walk the dog");
});

test("a new task typed with a name a record already has (no pick): reuses its id", async t => {
  await setup(t, "- [ ] t4", { t4: { name: "Walk" } });
  await saveNewTask("walk", PICK, "- [ ] walk [created:: 2026-11-02]");
  assert.match(lines(), /^- \[ \] t4 \[created:: 2026-11-02\]\n/);
  assert.deepEqual(Object.keys(definitions()), ["t4"]);
});

test("a new task to the pool: a record with pool: true, no line", async t => {
  await setup(t, "- [ ] t1");
  assert.equal(await saveNewTask("water herbs", { ...PICK, pool: true }, "- [ ] water herbs [created:: 2026-11-02]"), "t2");
  assert.deepEqual(definitions().t2.pool, true);   // t1 is taken by the line
  assert.equal(lines(), "- [ ] t1");
});

test("a pool item dropped on a day: its id in a new open line", async t => {
  await setup(t, "- [ ] t9", { t1: { name: "water herbs", pool: true } });
  const parts = notices();
  try {
    await makeActions({ today: "2026-11-02" }).place(taskStore.pool[0], "2026-11-04", false);
    assert.equal(lines(), "- [ ] t1 [created:: 2026-11-02] [due:: 2026-11-04]\n- [ ] t9");
    await parts[1].onclick();
    assert.equal(lines(), "- [ ] t9");
    assert.equal(definitions().t1.pool, true);
  } finally { delete globalThis.document; }
});

test("a purchase's price is independent of digits in the reward name", async t => {
  await setup(t, "- [x] t1\n", RECS, { bought: { p1: { date: "2026-10-01", name: "1984", price: 2 } } });
  assert.equal(await logPurchase("Candy", 3), true);   // 5 earned − 2 spent = 3
  assert.match(JSON.stringify(await purchases.all()), /Candy/);
});

test("two purchases at once: the second sees the first (10 gold, two for 10: one goes through)", async t => {
  await setup(t, "- [x] t1\n- [x] t1\n", RECS);
  const [one, two] = await Promise.all([logPurchase("Tea", 10), logPurchase("Cake", 10)]);
  assert.deepEqual([one, two], [true, false]);
  assert.doesNotMatch(JSON.stringify(await purchases.all()), /Cake/);
});

test("a purchase for 2.5 counts 2.5", async t => {
  await setup(t, "- [x] t1\n", RECS, { bought: { p1: { date: "2026-10-01", name: "Tea", price: 2.5 } } });
  assert.equal(await logPurchase("Cake", 3), false);   // 5 − 2.5 = 2.5
  assert.equal(await logPurchase("Gum", 2.5), true);
  assert.equal((await purchases.all()).p2.price, 2.5);
});

test("a purchase costing 1000 is charged in full", async t => {
  await setup(t, "- [x] t3\n", RECS, { bought: { p1: { date: "2026-10-01", name: "Tea", price: 1000 } } });
  assert.equal(await logPurchase("Gum", 1), false);   // 25 − 1000
});

test("a recurring task with no predecessor on the day can move among one-offs", async t => {
  const day = "2026-11-02", recs = { t1: { name: "a" }, t2: { name: "b" }, t3: { name: "c" }, t4: { name: "d", after_id: "t99" } };
  const copies = ["t1", "t2", "t3", "t4 [repeat:: every day]"].map(l => `- [ ] ${l} [due:: ${day}]`);
  await setup(t, copies.join("\n"), recs);
  const tasks = taskStore.tasks;
  const model = new CalendarData({ tasks, poolLines: [], days: [day], today: day, areaOrder: [] });
  await makeActions({ today: day, model }).reorder(tasks[3], tasks[0], false, day);   // d before a
  assert.deepEqual(Object.fromEntries(Object.entries(definitions()).map(([k, r]) => [k, r.position])),
    { t1: 1, t2: 2, t3: 3, t4: 0 });
});

test("a drop on a task outside the group does nothing", async t => {
  const day = "2026-11-02", recs = { t1: { name: "a" }, t2: { name: "b" },
    t3: { name: "c", daytime: "evening" } };
  const copies = ["t1", "t2", "t3 [repeat:: every day]"].map(l => `- [ ] ${l} [due:: ${day}]`);
  await setup(t, copies.join("\n"), recs);
  const tasks = taskStore.tasks;
  const model = new CalendarData({ tasks, poolLines: [], days: [day], today: day, areaOrder: [] });
  const before = definitions();
  await makeActions({ today: day, model }).reorder(tasks[0], tasks[2], false, day);
  assert.deepEqual(definitions(), before);
});

test("a corrupt replacement database leaves task creation and the last good task unchanged", async t => {
  const { files } = await setup(t, "- [ ] t1");
  const broken = new Uint8Array([1, 2, 3]).buffer;
  files[DATABASE] = broken;
  await assert.rejects(saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]"));
  assert.equal(lines(), "- [ ] t1");
  assert.equal(files[DATABASE], broken);
});

test("a 🔁 task set to done in the Tasks dialog: both lines get the id, the name stays clean", async t => {
  await setup(t, "- [ ] t1 [repeat:: every day] [due:: 2026-11-02]", { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const edited = "- [ ] walk [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] walk [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]";
  await saveTaskEdit(item, await readTaskEdit(item), PICK, edited);
  assert.equal(definitions().t1.name, "walk");
  assert.equal(lines(), "- [ ] t1 [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] t1 [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]");
});

test("a new id includes tasks whose occurrence has only a placeholder definition", async t => {
  await setup(t, "- [ ] t7", { t1: { name: "walk" } });
  await saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]");
  assert.match(lines(), /^- \[ \] t8 /);
});

test("two new tasks saved at once: two ids, two lines, two records", async t => {
  await setup(t, "");
  await Promise.all([
    saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]"),
    saveNewTask("read", PICK, "- [ ] read [created:: 2026-11-02]"),
  ]);
  assert.equal(lines(), "- [ ] t2 [created:: 2026-11-02]\n- [ ] t1 [created:: 2026-11-02]");
  assert.deepEqual(Object.entries(definitions()).map(([id, r]) => [id, r.name]), [["t1", "stretch"], ["t2", "read"]]);
});

// the notices' texts, and their Undo buttons (a document just big enough for undoNotice)
const notices = () => {
  const parts = [];
  globalThis.document = {
    createDocumentFragment: () => ({ append: (...x) => parts.push(...x), appendChild: el => (parts.push(el), el) }),
    createElement: () => ({}),
  };
  return parts;
};

test("the deletion notice names the task", async t => {
  await setup(t, "- [ ] t1", { t1: { name: "walk" } });
  await makeActions({ today: "2026-11-02" }).remove(taskStore.tasks[0]);
  assert.equal(Notice.last, "🗑 walk");
});

test("deleting the last copy removes its whole record", async t => {
  const record = { name: "walk", variants: ["near", "far"], current_variant: "far", difficulty: "easy" };
  const records = { t1: record, t10: { name: "keep" } };
  for (const master of ["- [ ] t1", "- [ ] t1\n- [ ] t10"]) {
    await setup(t, master, records);
    assert.equal(await deleteTaskLine(taskStore.tasks[0]), true);
    assert.equal(lines(), master.trimEnd().split("\n").slice(1).join("\n"));
    assert.deepEqual(definitions(), { t10: records.t10 });
  }
});

test("an undated, completed, skipped, pool or project copy keeps the record", async t => {
  const line = "- [ ] t1 [due:: 2026-11-30]\n";
  for (const [remaining, pool, project] of [
    ["- [ ] t1", false, false], ["- [x] t1", false, false], ["- [-] t1", false, false],
    ["", true, false], ["", false, true],
  ]) {
    const records = { t1: { name: "walk", pool } };
    const projects = { p1: { name: "Garden", stages: [{ id: "st1", name: "Work", tasks: project ? ["t1"] : [] }] } };
    await setup(t, line + remaining, records, { projects });
    await deleteTaskLine(taskStore.tasks[0]);
    assert.equal(lines(), remaining);
    assert.deepEqual(definitions(), records);
  }
});

test("a failed SQLite save rolls back both deletion and its definition change", async t => {
  const line = "- [ ] t1";
  const records = { t1: { name: "walk" } };
  const { io } = await setup(t, line, records);
  io.failing = 1;
  await assert.rejects(deleteTaskLine(taskStore.tasks[0]), /disk/);
  assert.equal(lines(), line);
  assert.deepEqual(definitions(), records);
});

test("deleting a Pool card preserves its record when its history or project still uses it", async t => {
  for (const master of ["- [ ] t1", "- [x] t1", "- [-] t1", ""]) {
    const projects = master ? {} : { p1: { name: "Garden", stages: [{ id: "st1", name: "Work", tasks: ["t1"] }] } };
    const records = { t1: { name: "water herbs", pool: true } };
    await setup(t, master, records, { projects });
    await makeActions({ today: "2026-11-02" }).remove(taskStore.pool[0]);
    assert.deepEqual(definitions(), { t1: { name: "water herbs" } });
    assert.equal(lines(), master);
    assert.equal(Notice.last, "🗑 water herbs");
  }
});

test("deleting a Pool-only task removes its record and protects against stale placement", async t => {
  const records = { t1: { name: "water herbs", pool: true, area: "body", difficulty: "easy" } };
  const master = "- [x] t10";
  await setup(t, master, records);
  const task = taskStore.pool[0];
  const actions = makeActions({ today: "2026-11-02" });

  await actions.remove(task);
  assert.deepEqual(definitions(), { t10: {} });
  assert.equal(await actions.place(task, "2026-11-04", false), false);
  assert.equal(lines(), master);
});

test("Missed? completes on its own day; Undo restores the original recurring task", async t => {
  try {
    const seen = [], day = "2026-11-01";
    const before = `- [ ] t1 [repeat:: every day] [due:: ${day}]`;
    await setup(t, before, { t1: { name: "walk" } });
    const task = taskStore.tasks[0];
    const TASKS = { executeToggleTaskDoneCommand(line, path) {
      seen.push(path);
      return line.replace("2026-11-01", "2026-11-03") + "\n"
        + line.replace("[ ]", "[x]") + " [completion:: 2026-11-02]";
    } };
    const undo = await makeActions({ today: "2026-11-02", TASKS }).doneOnItsDay(task);
    assert.deepEqual(seen, [MASTER]);
    assert.ok(lines().includes(`[completion:: ${day}]`));
    await undo();
    assert.equal(lines(), before);
  } finally { delete globalThis.document; }
});

test("a task placed on a day says where, and Undo puts it back", async t => {
  const parts = notices();
  try {
    const before = "- [ ] t1 [due:: 2026-11-02]";
    await setup(t, before, { t1: { name: "walk" } });
    await makeActions({ today: "2026-11-02" }).place(taskStore.tasks[0], "2026-11-05", false);
    assert.equal(lines(), "- [ ] t1 [due:: 2026-11-05]\n- [-] t1 [due:: 2026-11-02] [cancelled:: 2026-11-02]");
    assert.equal(parts[0], "↪ 05.11 walk  ");
    await parts[1].onclick();
    assert.equal(lines(), before);
  } finally { delete globalThis.document; }
});

test("placing a repeat in the past after Tasks is switched off keeps it open and explains why", async t => {
  const parent = "- [ ] t1 [repeat:: every week] [due:: 2026-11-02]";
  const child = "    - [ ] t2 [due:: 2026-11-02]";
  const records = { t1: { name: "Training", subtasks: ["t2"] }, t2: { name: "Stretch" } };
  for (const line of [0, 1]) {
    const before = [parent, child].join("\n");
    await setup(t, before, records);
    const registry = app.plugins.plugins;
    const api = { executeToggleTaskDoneCommand() { throw new Error("used disabled Tasks"); } };
    registry["obsidian-tasks-plugin"] = { apiV1: api };
    const actions = makeActions({ today: "2026-11-02", TASKS: api });
    delete registry["obsidian-tasks-plugin"];
    assert.ok(!await actions.place(taskStore.tasks[line], "2026-11-01", true));
    assert.match(Notice.last, /Включите.*Tasks/);
    assert.equal(lines(), before);
    assert.deepEqual(definitions(), records);
  }
});

test("with Tasks off a one-off can still be completed in the past and a repeat scheduled ahead", async t => {
  notices();
  try {
    const repeat = "- [ ] t1 [repeat:: every week] [due:: 2026-11-03]";
    const once = "- [ ] t2 [due:: 2026-11-02]";
    await setup(t, [repeat, once].join("\n"), { t1: {}, t2: {} });
    const actions = makeActions({ today: "2026-11-02" });
    const [training, walk] = taskStore.tasks;
    assert.ok(await actions.place(walk, "2026-11-01", true));
    assert.ok(await actions.place(training, "2026-11-04", false));
    assert.equal(lines(), "- [ ] t1 [repeat:: every week] [due:: 2026-11-04]\n"
      + "- [x] t2 [due:: 2026-11-02] [completion:: 2026-11-01]");
  } finally { delete globalThis.document; }
});

test("archiving a partially finished group keeps completed history and restores its unfinished children", async t => {
  const parent = "- [ ] t1 [repeat:: every week] [due:: 2026-12-04]";
  const workout = "    - [ ] t2 [due:: 2026-12-04]";
  const hair = "    - [x] t3 [due:: 2026-12-04] [completion:: 2026-12-04]";
  const separate = "- [ ] t3 [due:: 2026-12-06]";
  const records = { t1: { name: "Физуха", subtasks: ["t2", "t3"] },
    t2: { name: "Тренировка" }, t3: { name: "Помыть голову" } };
  await setup(t, [parent, workout, hair, separate].join("\n"), records);
  assert.ok(await archiveTask(taskStore.tasks[0]));
  assert.equal(lines(), [hair.trimStart(), separate].join("\n"));
  assert.ok(await restoreTask(taskStore.archived[0], "2026-12-11"));
  assert.equal(lines(), [parent.replace("12-04", "12-11"), workout.replace("12-04", "12-11"),
    hair.trimStart(), separate].join("\n"));
});
