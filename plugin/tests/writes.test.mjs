import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { setApp } from "#/shared/host/index.js";
import { logPurchase } from "#/features/buy-reward/index.js";
import {
  Task, addTask, archiveTask, editTaskLine, restoreTask, saveRecords, taskFromPool, taskStore,
} from "#/entities/task/index.js";
import { saveNewTask } from "#/features/new-task/index.js";
import { readTaskEdit, saveTaskEdit } from "#/features/edit-task/index.js";
import { makeActions } from "#/pages/calendar/ui/actions.js";
import { PROJECTS } from "#/shared/config/index.js";
import { deleteTaskLine } from "#/features/edit-task/scenario/deleteTask.js";
import { CalendarData } from "#/pages/calendar/model/calendarData.js";
import { app } from "#/shared/host/index.js";
import { Stage } from "#/entities/project/index.js";

const MASTER = "00 System/Data/Tasks/Master.md", RECORDS = "00 System/Data/Tasks/tasks.json", BUY = "00 System/Data/purchases.json";
const later = () => new Promise(r => setTimeout(r, 5));
// a vault in memory: its task notes in the store (done tasks earn gold) and Purchases' lines through a
// Dataview
const vault = (files = {}, records = {}) => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-02" }) };
  const lines = prefix => Object.entries(files).filter(([p]) => p.startsWith(prefix)).flatMap(([, t]) => t.split("\n"))
    .filter(l => /^- /.test(l)).map(l => ({ text: l.replace(/^- /, "") }));

  if (Object.keys(records).length) files[RECORDS] = JSON.stringify(records, null, 2);
  setMaster(files[MASTER] ?? null);
  setTaskRecords(records);
  const app = {
    plugins: { plugins: { dataview: { api: { pages: src => ({ file: { lists: lines(src.slice(1, -1)) } }) } } } },
    vault: {
      getFileByPath: p => p in files ? { path: p } : null,
      getFolderByPath: () => ({}),
      getAbstractFileByPath: p => ({ path: p }),
      cachedRead: async f => files[f.path],
      // a write lands a moment later, like a real one (and Dataview sees it later still)
      process: async (f, fn) => { await later(); files[f.path] = fn(files[f.path]); },
      read: async f => files[f.path],
      adapter: { exists: async p => p in files, read: async p => files[p] },
      create: async (p, text) => { await later(); files[p] = text; },
    },
  };
  setApp(app);
  return files;
};
// done tasks' records: their difficulty is their gold
const RECS = { t1: { difficulty: "medium" }, t2: { difficulty: "easy" }, t3: { difficulty: "epic" } };

test("a purchase is logged only when the gold covers it", async () => {
  const files = vault({ [MASTER]: "- [x] t1\n- [x] t2\n", [BUY]: JSON.stringify({ p1: { date: "2026-10-01", name: "Tea", price: 3 } }) }, RECS);
  assert.equal(await logPurchase("Coffee", 5), false);   // 5 + 2 earned − 3 spent = 4
  assert.doesNotMatch(files[BUY], /Coffee/);
  assert.equal(await logPurchase("Candy", 4), true);
  assert.deepEqual(JSON.parse(files[BUY]).p2, { date: "2026-11-02", name: "Candy", price: 4 });
});

test("a new task goes to the top of Master.md; none is made when Master.md is missing", async () => {
  const files = vault({ [MASTER]: "- [ ] old\n" });
  assert.equal(await addTask("- [ ] new"), true);
  assert.equal(files[MASTER], "- [ ] new\n- [ ] old\n");
  const none = vault({});
  assert.equal(await addTask("- [ ] new"), false);
  assert.deepEqual(none, {});
});

const json = (files) => JSON.parse(files[RECORDS]);

test("archive parks all open copies by ID, preserves history and restores each copy on its own date", async () => {
  const copies = [
    "- [ ] t1 [created:: 2026-10-01] [scheduled:: 2026-12-05]",
    "- [ ] t1 [repeat:: every week on Monday when done] [start:: 2026-12-01] [due:: 2026-12-07]",
  ];
  const history = "- [x] t1 [completion:: 2026-12-01]\n- [-] t1 [cancelled:: 2026-12-02]\n- [ ] t11";
  const records = { t1: { name: "Walk", pool: true, area: "body", variants: ["park", "town"], currVariant: "town" } };
  const files = vault({ [MASTER]: [...copies, history].join("\n") }, records);
  const active = taskStore.tasks[1], pool = taskStore.pool[0];
  assert.equal(await archiveTask(active), true);
  assert.deepEqual(json(files).t1, { ...records.t1, archived: copies });
  assert.equal(files[MASTER], history);
  setTaskRecords(json(files));
  // Master and tasks.json can be delivered in either order by vaultSync.
  assert.deepEqual(taskStore.tasks.map(t => t.status), ["x", "-", " "]);
  assert.deepEqual([...Stage.index(taskStore.tasks).keys()], ["t11"]);
  assert.equal(taskStore.pool.length, 0);
  const [archived] = taskStore.archived;
  assert.equal(taskStore.archived.length, 1);
  assert.equal(archived.rule, "every week on Monday when done");
  assert.equal(await taskFromPool(pool, "2026-12-08", false, "2026-12-02"), false);
  assert.equal(await restoreTask(archived, ["2026-12-08", null]), true);
  assert.equal(files[MASTER], [
    "- [ ] t1 [created:: 2026-10-01] [due:: 2026-12-08]",
    "- [ ] t1 [repeat:: every week on Monday when done]", history,
  ].join("\n"));
  assert.deepEqual(json(files), records);
  assert.equal(await restoreTask(archived, null), false);
});

test("restore later returns every copy undated and keeps the recurring copy paused", async () => {
  const lines = [
    "- [ ] t3 [created:: 2026-11-01] [due:: 2026-12-05]",
    "- [ ] t3 [repeat:: every week] [scheduled:: 2026-12-06]",
    "- [ ] t3 [due:: 2026-12-09]",
  ];
  const files = vault({ [MASTER]: lines.join("\n") }, { t3: { name: "Study" } });
  assert.equal(await archiveTask(taskStore.tasks[0]), true);
  setTaskRecords(json(files));
  assert.equal(await restoreTask(taskStore.archived[0], null), true);
  setTaskRecords(json(files));
  setMaster(files[MASTER]);
  assert.deepEqual(taskStore.tasks.map(t => [t.id, t.created, t.isPaused, t.date]), [
    ["t3", "2026-11-01", false, null], ["t3", null, true, null], ["t3", null, false, null],
  ]);
});

test("restoring a Pool-only task for later needs no native line; a chosen day adds one copy", async () => {
  const record = { name: "Rest", pool: true };
  for (const day of [null, "2026-12-21"]) {
    const files = vault(day ? { [MASTER]: "# Tasks" } : {}, { t4: record });
    assert.equal(await archiveTask(taskStore.pool[0]), true);
    setTaskRecords(json(files));
    assert.equal(await restoreTask(taskStore.archived[0], day), true);
    assert.deepEqual(json(files).t4, record);
    assert.equal(files[MASTER], day ? "- [ ] t4 [created:: 2026-11-02] [due:: 2026-12-21]\n# Tasks" : undefined);
  }
});

test("archived history supports deletion without losing its record and rejects reopening from a stale control", async () => {
  const record = { name: "Rest", archived: ["- [ ] t4"] };
  const files = vault({ [MASTER]: "- [x] t4 [completion:: 2026-11-02]" }, { t4: record });
  const done = taskStore.tasks[0];
  assert.equal(await editTaskLine(done, line => line.replace("[x]", "[ ]")), null);
  assert.equal(files[MASTER], done.line);
  assert.equal(await deleteTaskLine(done), true);
  assert.deepEqual(json(files).t4, record);
});

test("archive and restore keep both files consistent when the second write fails", async () => {
  const line = "- [ ] t1 [repeat:: every day] [due:: 2026-12-04]";
  const record = { name: "Walk" };
  const files = vault({ [MASTER]: line }, { t1: record });
  const process = app.vault.process;
  const failOn = path => { app.vault.process = (file, fn) => {
    if (file.path === path) throw new Error("disk full");
    return process(file, fn);
  }; };
  failOn(MASTER);
  await assert.rejects(archiveTask(taskStore.tasks[0]), /disk full/);
  assert.deepEqual(json(files).t1, record);
  assert.equal(files[MASTER], line);
  app.vault.process = process;
  assert.equal(await archiveTask(taskStore.tasks[0]), true);
  setTaskRecords(json(files));
  failOn(RECORDS);
  await assert.rejects(restoreTask(taskStore.archived[0], null), /disk full/);
  assert.deepEqual(json(files).t1.archived, [line]);
  assert.equal(files[MASTER], "");
});

test("saveRecords merges a patch into a record, a missing file is made", async () => {
  const files = vault({});
  await saveRecords({ t1: { name: "walk", area: null } });
  assert.deepEqual(json(files), { t1: { name: "walk", area: null } });
  await saveRecords({ t1: { area: "body" }, t2: { name: "read" } });
  assert.equal(files[RECORDS], JSON.stringify({ t1: { name: "walk", area: "body" }, t2: { name: "read" } }, null, 2));

});

test("a new id is the biggest one plus one", () => {
  assert.equal(Task.newId(new Map()), "t1");
  assert.equal(Task.newId(new Map([["t2", {}], ["t10", {}]])), "t11");
  assert.equal(Task.newId(new Map([["t2", {}], ["x", {}], ["tea", {}]])), "t3");
});

const PICK = { difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" };

test("editing a task: the picks and the new name go to its record, its dates to its line", async () => {
  const rec = { name: "walk", difficulty: null, area: null, daytime: null, goal: null, sticker: null, after: null };
  const files = vault({ [MASTER]: "- [ ] t1 [due:: 2026-11-03]\n" }, { t1: rec });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  const undo = await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(json(files).t1, { ...rec, ...{ difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" }, name: "walk far" });
  assert.equal(files[MASTER], "- [ ] t1 [due:: 2026-11-05]\n");
  await undo();
  assert.deepEqual(json(files).t1, rec);
  assert.equal(files[MASTER], "- [ ] t1 [due:: 2026-11-03]\n");
});

test("Undo from an earlier edit preserves a later rename or deletion of the same task", async () => {
  for (const action of ["rename", "delete"]) {
    const files = vault({ [MASTER]: "- [ ] t1\n" }, { t1: { name: "Work" } });
    const task = taskStore.tasks[0];
    const undo = await saveTaskEdit(task, await readTaskEdit(task), PICK, "- [ ] Daily");
    setTaskRecords(json(files));
    const edited = taskStore.tasks[0];
    if (action === "rename") {
      assert.ok(await saveTaskEdit(edited, await readTaskEdit(edited), PICK, "- [ ] Review"));
    } else {
      assert.ok(await deleteTaskLine(edited));
    }
    assert.equal(await undo(), false);
    assert.equal(json(files).t1?.name, action === "rename" ? "Review" : undefined);
    assert.equal(files[MASTER], action === "rename" ? "- [ ] t1\n" : "");
  }
});

test("pool membership on an existing task preserves its scheduled and completed occurrences", async () => {
  const log = "- [ ] t1 [due:: 2026-11-20]\n- [x] t1 [completion:: 2026-11-13]\n";
  const files = vault({ [MASTER]: log }, { t1: { name: "cook soup" } });
  const item = taskStore.tasks[0];
  const edited = "- [ ] cook soup [due:: 2026-11-20]";
  for (const pool of [true, false]) {
    const read = await readTaskEdit(item);
    assert.equal(read.preset.pool, !pool);
    await saveTaskEdit(item, read, { ...read.preset, pool }, edited);
    assert.equal(!!json(files).t1.pool, pool);
    assert.equal(files[MASTER], log);
  }
});

test("renamed to another task's name: the record is renamed, the two ids stay", async () => {
  const files = vault({ [MASTER]: "- [ ] t1\n- [ ] t2\n" }, { t1: { name: "walk" }, t2: { name: "read" } });
  const item = taskStore.tasks[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "- [ ] read");
  assert.equal(json(files).t1.name, "read");
  assert.equal(json(files).t2.name, "read");
  assert.equal(files[MASTER], "- [ ] t1\n- [ ] t2\n");
});

test("a cancelled Tasks dialog writes nothing", async () => {
  const files = vault({ [MASTER]: "- [ ] t1\n" }, { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "");
  assert.deepEqual(json(files), { t1: { name: "walk" } });
});

test("the line changed while the dialogs were open: nothing saved, record and line as they were", async () => {
  const files = vault({ [MASTER]: "- [ ] t1 [due:: 2026-11-03]\n" }, { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  files[MASTER] = "- [x] t1 [due:: 2026-11-03]\n";
  await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(json(files), { t1: { name: "walk" } });
  assert.equal(files[MASTER], "- [x] t1 [due:: 2026-11-03]\n");
});

test("the 🔁 rule changed meanwhile, the date edited: line and record untouched", async () => {
  const files = vault({ [MASTER]: "- [ ] t1 [repeat:: every day] [due:: 2026-11-03]\n" }, { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  const meanwhile = "- [ ] t1 [repeat:: every week] [due:: 2026-11-03]\n";
  files[MASTER] = meanwhile;
  await saveTaskEdit(item, read, PICK, "- [ ] walk [repeat:: every day] [due:: 2026-11-05]");
  assert.equal(files[MASTER], meanwhile);
  assert.deepEqual(json(files), { t1: { name: "walk" } });
});

test("the line ticked meanwhile, only the picks changed: the record untouched", async () => {
  const files = vault({ [MASTER]: "- [ ] t1 [due:: 2026-11-03]\n" }, { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const read = await readTaskEdit(item);
  files[MASTER] = "- [x] t1 [due:: 2026-11-03]\n";
  await saveTaskEdit(item, read, PICK, "- [ ] walk [due:: 2026-11-03]");
  assert.deepEqual(json(files), { t1: { name: "walk" } });
  assert.equal(files[MASTER], "- [x] t1 [due:: 2026-11-03]\n");
});

test("a pool item: the window's picks and name go to its record, no line", async () => {
  const files = vault({ [MASTER]: "- [ ] t2\n" }, { t1: { name: "water herbs", pool: true } });
  const item = taskStore.pool[0];
  const read = await readTaskEdit(item);
  assert.equal(read.preset.name, "water herbs");
  await saveTaskEdit(item, read, { ...PICK, name: "feed herbs" }, null);
  assert.deepEqual(json(files).t1, { name: "feed herbs", pool: true, difficulty: "easy", area: "body", daytime: "evening", sticker: "a.webp" });
  assert.equal(files[MASTER], "- [ ] t2\n");
});

test("a new task: a new name gets a new id, a past name its old one; the line goes on top", async () => {
  const files = vault({ [MASTER]: "- [ ] t4 [due:: 2026-11-03]\n" }, { t4: { name: "walk", goal: null } });
  assert.equal(await saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02] [due:: 2026-11-06]"), "t5");
  assert.equal(files[MASTER], "- [ ] t5 [created:: 2026-11-02] [due:: 2026-11-06]\n- [ ] t4 [due:: 2026-11-03]\n");
  assert.deepEqual(json(files).t5, { name: "stretch", difficulty: "easy", area: "body", daytime: "evening", goal: null, sticker: "a.webp" });
  setTaskRecords(json(files));
  const beforeWalk = files[MASTER];
  let undo;
  assert.equal(await saveNewTask("Walk ", PICK, "- [ ] Walk  [created:: 2026-11-02]", "t4",
    revert => { undo = revert; }), "t4");
  assert.match(files[MASTER], /^- \[ \] t4 \[created:: 2026-11-02\]\n/);
  assert.equal(Object.keys(json(files)).length, 2);
  await undo();
  assert.equal(files[MASTER], beforeWalk);
  assert.deepEqual(json(files).t4, { name: "walk", goal: null });
});

test("a past task picked, its words changed in the Tasks dialog: a new task, the past one keeps its name", async () => {
  const files = vault({ [MASTER]: "- [ ] t4\n" }, { t4: { name: "walk", goal: null } });
  await saveNewTask("walk", PICK, "- [ ] walk the dog [created:: 2026-11-02]", "t4");
  assert.match(files[MASTER], /^- \[ \] t5 /);
  assert.equal(json(files).t4.name, "walk");
  assert.equal(json(files).t5.name, "walk the dog");
});

test("a new task typed with a name a record already has (no pick): reuses its id", async () => {
  const files = vault({ [MASTER]: "- [ ] t4\n" }, { t4: { name: "Walk", goal: null } });
  await saveNewTask("walk", PICK, "- [ ] walk [created:: 2026-11-02]");
  assert.match(files[MASTER], /^- \[ \] t4 \[created:: 2026-11-02\]\n/);
  assert.deepEqual(Object.keys(json(files)), ["t4"]);
});

test("a new task to the pool: a record with pool: true, no line", async () => {
  const files = vault({ [MASTER]: "- [ ] t1\n" });
  assert.equal(await saveNewTask("water herbs", { ...PICK, pool: true }, "- [ ] water herbs [created:: 2026-11-02]"), "t2");
  assert.deepEqual(json(files).t2.pool, true);   // t1 is taken by the line
  assert.equal(files[MASTER], "- [ ] t1\n");
});

test("a pool item dropped on a day: its id in a new open line", async () => {
  const files = vault({ [MASTER]: "- [ ] t9\n" }, { t1: { name: "water herbs", pool: true } });
  const parts = notices();
  try {
    await makeActions({ today: "2026-11-02" }).place(taskStore.pool[0], "2026-11-04", false);
    assert.equal(files[MASTER], "- [ ] t1 [created:: 2026-11-02] [due:: 2026-11-04]\n- [ ] t9\n");
    await parts[1].onclick();
    assert.equal(files[MASTER], "- [ ] t9\n");
    assert.equal(json(files).t1.pool, true);
  } finally { delete globalThis.document; }
});

test("a purchase's price is independent of digits in the reward name", async () => {
  const files = vault({ [MASTER]: "- [x] t1\n", [BUY]: JSON.stringify({ p1: { date: "2026-10-01", name: "1984", price: 2 } }) }, RECS);
  assert.equal(await logPurchase("Candy", 3), true);   // 5 earned − 2 spent = 3
  assert.match(files[BUY], /Candy/);
});

test("two purchases at once: the second sees the first (10 gold, two for 10: one goes through)", async () => {
  const files = vault({ [MASTER]: "- [x] t1\n- [x] t1\n" }, RECS);
  const [one, two] = await Promise.all([logPurchase("Tea", 10), logPurchase("Cake", 10)]);
  assert.deepEqual([one, two], [true, false]);
  assert.doesNotMatch(files[BUY], /Cake/);
});

test("a purchase for 2.5 counts 2.5", async () => {
  const files = vault({ [MASTER]: "- [x] t1\n", [BUY]: JSON.stringify({ p1: { date: "2026-10-01", name: "Tea", price: 2.5 } }) }, RECS);
  assert.equal(await logPurchase("Cake", 3), false);   // 5 − 2.5 = 2.5
  assert.equal(await logPurchase("Gum", 2.5), true);
  assert.equal(JSON.parse(files[BUY]).p2.price, 2.5);
});

test("a purchase costing 1000 is charged in full", async () => {
  vault({ [MASTER]: "- [x] t3\n", [BUY]: JSON.stringify({ p1: { date: "2026-10-01", name: "Tea", price: 1000 } }) }, RECS);
  assert.equal(await logPurchase("Gum", 1), false);   // 25 − 1000
});

test("a recurring task with no predecessor on the day can move among one-offs", async () => {
  const day = "2026-11-02", recs = { t1: { name: "a" }, t2: { name: "b" }, t3: { name: "c" }, t4: { name: "d", after: "t99" } };
  const lines = ["t1", "t2", "t3", "t4 [repeat:: every day]"].map(l => `- [ ] ${l} [due:: ${day}]`);
  const files = vault({ [MASTER]: lines.join("\n") }, recs);
  const tasks = taskStore.tasks;
  const model = new CalendarData({ tasks, poolLines: [], days: [day], today: day, areaOrder: [] });
  await makeActions({ today: day, model }).reorder(tasks[3], tasks[0], false, day);   // d before a
  assert.deepEqual(Object.fromEntries(Object.entries(json(files)).map(([k, r]) => [k, r.order])),
    { t1: 1, t2: 2, t3: 3, t4: 0 });
});

test("a drop on a task outside the group does nothing", async () => {
  const day = "2026-11-02", recs = { t1: { name: "a" }, t2: { name: "b" },
    t3: { name: "c", daytime: "evening" } };
  const lines = ["t1", "t2", "t3 [repeat:: every day]"].map(l => `- [ ] ${l} [due:: ${day}]`);
  const files = vault({ [MASTER]: lines.join("\n") }, recs);
  const tasks = taskStore.tasks;
  const model = new CalendarData({ tasks, poolLines: [], days: [day], today: day, areaOrder: [] });
  const before = files[RECORDS];
  await makeActions({ today: day, model }).reorder(tasks[0], tasks[2], false, day);
  assert.equal(files[RECORDS], before);
});

test("a tasks.json that isn't valid JSON: New task says so and saves nothing", async () => {
  const files = vault({ [MASTER]: "- [ ] t1\n", [RECORDS]: "{oops" });
  await saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]");
  assert.match(Notice.last, /tasks\.json isn't valid JSON — task not saved/);
  assert.equal(files[MASTER], "- [ ] t1\n");
  assert.equal(files[RECORDS], "{oops");
});

test("a 🔁 task set to done in the Tasks dialog: both lines get the id, the name stays clean", async () => {
  const files = vault({ [MASTER]: "- [ ] t1 [repeat:: every day] [due:: 2026-11-02]\n" }, { t1: { name: "walk" } });
  const item = taskStore.tasks[0];
  const edited = "- [ ] walk [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] walk [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]";
  await saveTaskEdit(item, await readTaskEdit(item), PICK, edited);
  assert.equal(json(files).t1.name, "walk");
  assert.equal(files[MASTER], "- [ ] t1 [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] t1 [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]\n");
});

test("a new id skips the ids of lines whose record is gone (lost to a sync conflict)", async () => {
  const files = vault({ [MASTER]: "- [ ] t7\n" }, { t1: { name: "walk" } });
  await saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]");
  assert.match(files[MASTER], /^- \[ \] t8 /);
});

test("two new tasks saved at once: two ids, two lines, two records", async () => {
  const files = vault({ [MASTER]: "" });
  await Promise.all([
    saveNewTask("stretch", PICK, "- [ ] stretch [created:: 2026-11-02]"),
    saveNewTask("read", PICK, "- [ ] read [created:: 2026-11-02]"),
  ]);
  assert.equal(files[MASTER], "- [ ] t2 [created:: 2026-11-02]\n- [ ] t1 [created:: 2026-11-02]\n");
  assert.deepEqual(Object.entries(json(files)).map(([id, r]) => [id, r.name]), [["t1", "stretch"], ["t2", "read"]]);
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

test("the deletion notice names the task", async () => {
  vault({ [MASTER]: "- [ ] t1\n" }, { t1: { name: "walk" } });
  await makeActions({ today: "2026-11-02" }).remove(taskStore.tasks[0]);
  assert.equal(Notice.last, "🗑 walk");
});

test("deleting the last copy removes its whole record", async () => {
  const record = { name: "walk", variants: ["near", "far"], currVariant: "far", difficulty: "easy" };
  const records = { t1: record, t10: { name: "keep" } };
  for (const master of ["- [ ] t1", "- [ ] t1\n- [ ] t10\n"]) {
    const files = vault({ [MASTER]: master }, records);
    assert.equal(await deleteTaskLine(taskStore.tasks[0]), true);
    assert.equal(files[MASTER], master.split("\n").slice(1).join("\n"));
    assert.deepEqual(json(files), { t10: records.t10 });
  }
});

test("an undated, completed, skipped, pool or project copy keeps the record", async () => {
  const line = "- [ ] t1 [due:: 2026-11-30]\n";
  for (const [remaining, pool, project] of [
    ["- [ ] t1", false, false], ["- [x] t1", false, false], ["- [-] t1", false, false],
    ["", true, false], ["", false, true],
  ]) {
    const records = { t1: { name: "walk", pool } };
    const projects = { p1: { stages: [{ tasks: project ? ["t1"] : [] }] } };
    const files = vault({ [MASTER]: line + remaining, [PROJECTS]: JSON.stringify(projects) }, records);
    await deleteTaskLine(taskStore.tasks[0]);
    assert.equal(files[MASTER], remaining);
    assert.deepEqual(json(files), records);
  }
});

test("a failed project read rolls back deletion", async () => {
  const master = "- [ ] t1";
  const records = { t1: { name: "walk" } };
  const files = vault({ [MASTER]: master, [PROJECTS]: "{" }, records);
  const task = taskStore.tasks[0];
  await assert.rejects(deleteTaskLine(task), SyntaxError);
  assert.equal(files[MASTER], master);
  assert.deepEqual(json(files), records);
});

test("deleting a Pool card preserves its record when its history or project still uses it", async () => {
  for (const master of ["- [ ] t1\n", "- [x] t1\n", "- [-] t1\n", ""]) {
    const projects = master ? {} : { p1: { stages: [{ tasks: ["t1"] }] } };
    const records = { t1: { name: "water herbs", pool: true } };
    const files = vault({ [MASTER]: master, [PROJECTS]: JSON.stringify(projects) }, records);
    await makeActions({ today: "2026-11-02" }).remove(taskStore.pool[0]);
    assert.deepEqual(json(files), { t1: { name: "water herbs" } });
    assert.equal(files[MASTER], master);
    assert.equal(Notice.last, "🗑 water herbs");
  }
});

test("deleting a Pool-only task removes its record and protects against stale placement", async () => {
  const records = { t1: { name: "water herbs", pool: true, area: "body", difficulty: "easy" } };
  const master = "- [x] t10\n";
  const files = vault({ [MASTER]: master }, records);
  const task = taskStore.pool[0];
  const actions = makeActions({ today: "2026-11-02" });

  await actions.remove(task);
  assert.deepEqual(json(files), {});
  assert.equal(await actions.place(task, "2026-11-04", false), false);
  assert.equal(files[MASTER], master);
});

test("Missed? completes on its own day; Undo restores the original recurring task", async () => {
  try {
    const seen = [], day = "2026-11-01";
    const before = `- [ ] t1 [repeat:: every day] [due:: ${day}]\n`;
    const files = vault({ [MASTER]: before }, { t1: { name: "walk" } });
    const t = taskStore.tasks[0];
    const TASKS = { executeToggleTaskDoneCommand(line, path) {
      seen.push(path);
      return line.replace("2026-11-01", "2026-11-03") + "\n"
        + line.replace("[ ]", "[x]") + " [completion:: 2026-11-02]";
    } };
    const undo = await makeActions({ today: "2026-11-02", TASKS }).doneOnItsDay(t);
    assert.deepEqual(seen, [MASTER]);
    assert.ok(files[MASTER].includes(`[completion:: ${day}]`));
    await undo();
    assert.equal(files[MASTER], before);
  } finally { delete globalThis.document; }
});

test("a task placed on a day says where, and Undo puts it back", async () => {
  const parts = notices();
  try {
    const before = "- [ ] t1 [due:: 2026-11-02]\n";
    const files = vault({ [MASTER]: before }, { t1: { name: "walk" } });
    await makeActions({ today: "2026-11-02" }).place(taskStore.tasks[0], "2026-11-05", false);
    assert.equal(files[MASTER], "- [ ] t1 [due:: 2026-11-05]\n- [-] t1 [due:: 2026-11-02] [cancelled:: 2026-11-02]\n");
    assert.equal(parts[0], "↪ 05.11 walk  ");
    await parts[1].onclick();
    assert.equal(files[MASTER], before);
  } finally { delete globalThis.document; }
});

test("placing a repeat in the past after Tasks is switched off keeps it open and explains why", async () => {
  const parent = "- [ ] t1 [repeat:: every week] [due:: 2026-11-02]";
  const child = "    - [ ] t2 [due:: 2026-11-02]";
  const records = { t1: { name: "Training", subtasks: ["t2"] }, t2: { name: "Stretch" } };
  for (const line of [0, 1]) {
    const before = [parent, child].join("\n");
    const files = vault({ [MASTER]: before }, records);
    const registry = app.plugins.plugins;
    const api = { executeToggleTaskDoneCommand() { throw new Error("used disabled Tasks"); } };
    registry["obsidian-tasks-plugin"] = { apiV1: api };
    const actions = makeActions({ today: "2026-11-02", TASKS: api });
    delete registry["obsidian-tasks-plugin"];
    assert.ok(!await actions.place(taskStore.tasks[line], "2026-11-01", true));
    assert.match(Notice.last, /Включите.*Tasks/);
    assert.equal(files[MASTER], before);
    assert.deepEqual(json(files), records);
  }
});

test("with Tasks off a one-off can still be completed in the past and a repeat scheduled ahead", async () => {
  notices();
  try {
    const repeat = "- [ ] t1 [repeat:: every week] [due:: 2026-11-03]";
    const once = "- [ ] t2 [due:: 2026-11-02]";
    const files = vault({ [MASTER]: [repeat, once].join("\n") }, { t1: {}, t2: {} });
    const actions = makeActions({ today: "2026-11-02" });
    const [training, walk] = taskStore.tasks;
    assert.ok(await actions.place(walk, "2026-11-01", true));
    assert.ok(await actions.place(training, "2026-11-04", false));
    assert.equal(files[MASTER], "- [ ] t1 [repeat:: every week] [due:: 2026-11-04]\n"
      + "- [x] t2 [due:: 2026-11-02] [completion:: 2026-11-01]");
  } finally { delete globalThis.document; }
});

test("archiving a partially finished group keeps completed history and restores its unfinished children", async () => {
  const parent = "- [ ] t1 [repeat:: every week] [due:: 2026-12-04]";
  const workout = "    - [ ] t2 [due:: 2026-12-04]";
  const hair = "    - [x] t3 [due:: 2026-12-04] [completion:: 2026-12-04]";
  const separate = "- [ ] t3 [due:: 2026-12-06]";
  const records = { t1: { name: "Физуха", subtasks: ["t2", "t3"] },
    t2: { name: "Тренировка" }, t3: { name: "Помыть голову" } };
  const files = vault({ [MASTER]: [parent, workout, hair, separate].join("\n") }, records);
  assert.ok(await archiveTask(taskStore.tasks[0]));
  assert.equal(files[MASTER], [hair.trimStart(), separate].join("\n"));
  setTaskRecords(json(files));
  assert.ok(await restoreTask(taskStore.archived[0], "2026-12-11"));
  assert.equal(files[MASTER], [parent.replace("12-04", "12-11"), workout.replace("12-04", "12-11"),
    hair.trimStart(), separate].join("\n"));
});
