
import { activeLines } from "./stubs/task-data.mjs";
import { TaskOccurrence } from "#/entities/task/model/taskOccurrence.js";
import { seedRecords } from "./stubs/records.mjs";
import { seedTasks, fixtureGroups } from "./stubs/task-data.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { testDatabase } from "./stubs/database.mjs";
import { seedProjects } from "./stubs/project-data.mjs";
import { Purchase } from "#/entities/shop/model/purchase.js";
import { DATABASE, MASTER } from "#/shared/config/paths.js";
import { logPurchase } from "#/features/buy-reward/index.js";
import {
  TaskOperations, deleteArchived, archiveTask, restoreTask, useTaskStore,
} from "#/entities/task/index.js";
import { saveNewTask } from "#/features/new-task/index.js";
import { readTaskEdit, saveTaskEdit } from "#/features/edit-task/index.js";
import { makeActions } from "#/pages/calendar/ui/actions.js";
import { CalendarData } from "#/pages/calendar/model/calendarData.js";
import { app } from "#/shared/host/index.js";
import { Stage } from "#/entities/project/index.js";

const taskStore = useTaskStore();

const lines = () => activeLines().join("\n");
const definitions = () => Object.fromEntries(taskStore.records);
const replaceLine = line => TaskOperations.transaction(tables => {
  if (line.includes("repeat:: every week")) tables.setRecord(1, { ...tables.record(1), recurrence_rule: "every week" });
  tables.replace(TaskOccurrence.all(), fixtureGroups([line], TaskOccurrence.all()));
  return true;
});

async function setup(t, text = "", records = {}, { projects, bought } = {}) {
  globalThis.window = { moment: () => ({ format: () => "2026-11-02" }) };
  const fixture = await testDatabase(t);
  await seedTasks(records, text);
  if (projects) await seedProjects(projects);
  if (bought) await seedRecords(Purchase, bought);
  return fixture;
}
// done tasks' records: their difficulty is their gold
const RECS = { 1: { difficulty: "medium" }, 2: { difficulty: "easy" }, 3: { difficulty: "epic" } };

test("a purchase is logged only when the gold covers it", async t => {
  await setup(t, "- [x] 1\n- [x] 2\n", RECS, { bought: { 1: { date: "2026-10-01", name: "Tea", price: 3 } } });
  assert.equal(await logPurchase("Coffee", 5), false);   // 5 + 2 earned − 3 spent = 4
  assert.doesNotMatch(JSON.stringify(await Purchase.all()), /Coffee/);
  assert.equal(await logPurchase("Candy", 4), true);
  assert.deepEqual((await Purchase.find(2)), { id: 2, date: "2026-11-02", name: "Candy", price: 4 });
});

test("new plans appear first and an extra date keeps the same task ID", async t => {
  await setup(t);
  const id = await saveNewTask("old", PICK, "- [ ] old [due:: 2026-11-03]");
  await saveNewTask("new", PICK, "- [ ] new [due:: 2026-11-04]");
  await saveNewTask("old", PICK, "- [ ] old [due:: 2026-11-05]", id);
  assert.deepEqual(taskStore.occurrences.map(task => task.task.name), ["old", "new", "old"]);
  assert.equal(taskStore.catalog.find(task => task.id === id).plan?.date ?? null, "2026-11-03");
});

test("restore without a date keeps the rule, history and variant queue", async t => {
  const record = { name: "walk", recurrence_rule: "every day", variants: ["A","B"], current_variant: "B" };
  const history = "- [x] 1 [repeat:: every day] [completion:: 2026-11-01]";
  await setup(t, "- [ ] 1 [due:: 2026-11-02]\n" + history, { 1: record });
  const active = taskStore.occurrences[0];
  assert.ok(await archiveTask(active));
  assert.equal(lines(), history);
  assert.ok(await restoreTask(taskStore.archived[0], null));
  assert.equal(taskStore.catalog[0].isPaused, true);
  assert.deepEqual(definitions()[1], record);
  assert.equal(lines(), history);
});

test("saveRecords creates records and merges subsequent patches", async t => {
  await setup(t);
  await TaskOperations.transaction(action => action.saveRecords({ 1: { name: "walk" } }));
  assert.deepEqual(definitions(), { 1: { name: "walk" } });
  await TaskOperations.transaction(action => action.saveRecords({ 1: { area: "body" }, 2: { name: "read" } }));
  assert.deepEqual(definitions(), { 1: { name: "walk", area: "body" }, 2: { name: "read" } });

});

test("SQLite allocates independent task IDs after a definition is removed", async t => {
  await setup(t);
  await TaskOperations.transaction(tables => {
    const first = tables.addRecord({ name: "First" });
    tables.setRecord(first, null);
    const second = tables.addRecord({ name: "Second" });
    assert.ok(Number.isInteger(first) && second > first);
    return true;
  });
});

const PICK = { difficulty: "easy", area: "body", daytime: "evening", sticker: { path: "Assets/a.webp" } };

test("moving today's occurrence in the editor keeps the original ID on the skipped date", async t => {
  await setup(t, "- [ ] 139 [due:: 2026-11-02]", { 139: { name: "Training" } });
  const [original] = taskStore.occurrences;
  const undo = await saveTaskEdit(original, await readTaskEdit(original), PICK,
    "- [ ] Training [due:: 2026-11-05]");
  const [plan, skip] = taskStore.occurrences;
  assert.equal(skip.id, original.id);
  assert.equal(skip.skippedOn, "2026-11-02");
  assert.equal(plan.date, "2026-11-05");
  assert.notEqual(plan.id, original.id);
  assert.ok(await undo());
  assert.equal(taskStore.catalog[0].plan.id, original.id);
  assert.equal(taskStore.occurrences.length, 1);
});

test("editing a task: the picks and the new name go to its record, its dates to its occurrence", async t => {
  const rec = { name: "walk" };
  await setup(t, "- [ ] 1 [due:: 2026-11-03]", { 1: rec });
  const item = taskStore.catalog[0];
  const read = await readTaskEdit(item);
  const undo = await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(definitions()[1], { ...rec, ...{ difficulty: "easy", area: "body", daytime: "evening", sticker: { id: 1, path: "Assets/a.webp" } }, name: "walk far" });
  assert.equal(lines(), "- [ ] 1 [due:: 2026-11-05]");
  await undo();
  assert.deepEqual(definitions()[1], rec);
  assert.equal(lines(), "- [ ] 1 [due:: 2026-11-03]");
});

test("Undo from an earlier edit preserves a later rename or deletion of the same task", async t => {
  for (const action of ["rename", "delete"]) {
    await setup(t, "- [ ] 1", { 1: { name: "Work" } });
    const task = taskStore.catalog[0];
    const undo = await saveTaskEdit(task, await readTaskEdit(task), PICK, "- [ ] Daily");
    const edited = taskStore.catalog[0];
    if (action === "rename") {
      assert.ok(await saveTaskEdit(edited, await readTaskEdit(edited), PICK, "- [ ] Review"));
    } else {
      assert.ok(await archiveTask(edited));
      assert.ok(await deleteArchived(taskStore.archived[0]));
    }
    assert.equal(await undo(), false);
    assert.equal(definitions()[1]?.name, action === "rename" ? "Review" : undefined);
    assert.equal(taskStore.catalog.length, action === "rename" ? 1 : 0);
  }
});

test("pool membership on an existing task preserves its scheduled and completed occurrences", async t => {
  const log = "- [ ] 1 [due:: 2026-11-20]\n- [x] 1 [completion:: 2026-11-13]";
  await setup(t, log, { 1: { name: "cook soup" } });
  const item = taskStore.catalog[0];
  const edited = "- [ ] cook soup [due:: 2026-11-20]";
  for (const pool of [true, false]) {
    const read = await readTaskEdit(item);
    assert.equal(read.preset.pool, !pool);
    await saveTaskEdit(item, read, { ...read.preset, pool }, edited);
    assert.equal(!!definitions()[1].pool, pool);
    assert.equal(lines(), log);
  }
});

test("renamed to another task's name: the record is renamed, the two ids stay", async t => {
  await setup(t, "- [ ] 1\n- [ ] 2", { 1: { name: "walk" }, 2: { name: "read" } });
  const item = taskStore.catalog[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "- [ ] read");
  assert.equal(definitions()[1].name, "read");
  assert.equal(definitions()[2].name, "read");
  assert.deepEqual(taskStore.catalog.map(t => t.id), [1, 2]);
});

test("a cancelled Tasks dialog writes nothing", async t => {
  await setup(t, "- [ ] 1", { 1: { name: "walk" } });
  const item = taskStore.catalog[0];
  await saveTaskEdit(item, await readTaskEdit(item), PICK, "");
  assert.deepEqual(definitions(), { 1: { name: "walk" } });
});

test("the line changed while the dialogs were open: nothing saved, record and line as they were", async t => {
  await setup(t, "- [ ] 1 [due:: 2026-11-03]", { 1: { name: "walk" } });
  const item = taskStore.catalog[0];
  const read = await readTaskEdit(item);
  await replaceLine("- [x] 1 [due:: 2026-11-03] [completion:: 2026-11-03]");
  await saveTaskEdit(item, read, PICK, "- [ ] walk far [due:: 2026-11-05]");
  assert.deepEqual(definitions(), { 1: { name: "walk" } });
  assert.equal(lines(), "- [x] 1 [due:: 2026-11-03] [completion:: 2026-11-03]");
});

test("the 🔁 rule changed meanwhile, the date edited: line and record untouched", async t => {
  await setup(t, "- [ ] 1 [repeat:: every day] [due:: 2026-11-03]", { 1: { name: "walk" } });
  const item = taskStore.catalog[0];
  const read = await readTaskEdit(item);
  const meanwhile = "- [ ] 1 [repeat:: every week] [due:: 2026-11-03]";
  await replaceLine(meanwhile);
  await saveTaskEdit(item, read, PICK, "- [ ] walk [repeat:: every day] [due:: 2026-11-05]");
  assert.equal(lines(), meanwhile);
  assert.deepEqual(definitions(), { 1: { name: "walk", recurrence_rule: "every week" } });
});

test("the line ticked meanwhile, only the picks changed: the record untouched", async t => {
  await setup(t, "- [ ] 1 [due:: 2026-11-03]", { 1: { name: "walk" } });
  const item = taskStore.catalog[0];
  const read = await readTaskEdit(item);
  await replaceLine("- [x] 1 [due:: 2026-11-03] [completion:: 2026-11-03]");
  await saveTaskEdit(item, read, PICK, "- [ ] walk [due:: 2026-11-03]");
  assert.deepEqual(definitions(), { 1: { name: "walk" } });
  assert.equal(lines(), "- [x] 1 [due:: 2026-11-03] [completion:: 2026-11-03]");
});

test("a pool item: the window's picks and name go to its record, no line", async t => {
  await setup(t, "- [ ] 2", { 1: { name: "water herbs", pool: true } });
  const item = taskStore.pool[0];
  const read = await readTaskEdit(item);
  assert.equal(read.preset.name, "water herbs");
  await saveTaskEdit(item, read, { ...PICK, name: "feed herbs" }, null);
  assert.deepEqual(definitions()[1], { name: "feed herbs", pool: true, difficulty: "easy", area: "body", daytime: "evening", sticker: { id: 1, path: "Assets/a.webp" } });
  assert.equal(definitions()[2].name, "2");
});

test("a new task: a new name gets a new id, a past name its old one; the line goes on top", async t => {
  await setup(t, "- [ ] 4 [due:: 2026-11-03]", { 4: { name: "walk" } });
  assert.equal(await saveNewTask("stretch", PICK, "- [ ] stretch [due:: 2026-11-06]"), 5);
  assert.equal(lines(), "- [ ] 5 [due:: 2026-11-06]\n- [ ] 4 [due:: 2026-11-03]");
  assert.deepEqual(definitions()[5], { name: "stretch", difficulty: "easy", area: "body", daytime: "evening", sticker: { id: 1, path: "Assets/a.webp" } });
  const beforeWalk = lines();
  let undo;
  assert.equal(await saveNewTask("Walk ", PICK, "- [ ] Walk [due:: 2026-11-07]", 4,
    revert => { undo = revert; }), 4);
  assert.equal(taskStore.occurrences[0].date, "2026-11-07");
  assert.equal(Object.keys(definitions()).length, 2);
  await undo();
  assert.equal(lines(), beforeWalk);
  assert.deepEqual(definitions()[4], { name: "walk" });
});

test("a past task picked, its words changed in the Tasks dialog: a new task, the past one keeps its name", async t => {
  await setup(t, "- [ ] 4", { 4: { name: "walk" } });
  await saveNewTask("walk", PICK, "- [ ] walk the dog", 4);
  assert.equal(taskStore.catalog[1].id, 5);
  assert.equal(definitions()[4].name, "walk");
  assert.equal(definitions()[5].name, "walk the dog");
});

test("a new task typed with a name a record already has (no pick): reuses its id", async t => {
  await setup(t, "- [ ] 4", { 4: { name: "Walk" } });
  await saveNewTask("walk", PICK, "- [ ] walk");
  assert.equal(taskStore.catalog[0].id, 4);
  assert.deepEqual([...taskStore.records.keys()], [4]);
});

test("a new task to the pool: a record with pool: true, no line", async t => {
  await setup(t, "- [ ] 1");
  assert.equal(await saveNewTask("water herbs", { ...PICK, pool: true }, "- [ ] water herbs"), 2);
  assert.deepEqual(definitions()[2].pool, true);   // 1 is taken by the line
  assert.equal(taskStore.catalog[0].id, 1);
});

test("a pool item dropped on a day: its id in a new open line", async t => {
  await setup(t, "- [ ] 9", { 1: { name: "water herbs", pool: true } });
  const parts = notices();
  try {
    await makeActions({ today: "2026-11-02" }).place(taskStore.pool[0], "2026-11-04", false);
    assert.equal(lines(), "- [ ] 1 [due:: 2026-11-04]");
    await parts[1].onclick();
    assert.equal(taskStore.catalog.find(task => task.id === 9).plan?.date ?? null, null);
    assert.equal(definitions()[1].pool, true);
  } finally { delete globalThis.document; }
});

test("a purchase's price is independent of digits in the reward name", async t => {
  await setup(t, "- [x] 1\n", RECS, { bought: { 1: { date: "2026-10-01", name: "1984", price: 2 } } });
  assert.equal(await logPurchase("Candy", 3), true);   // 5 earned − 2 spent = 3
  assert.match(JSON.stringify(await Purchase.all()), /Candy/);
});

test("two purchases at once: the second sees the first (10 gold, two for 10: one goes through)", async t => {
  await setup(t, "- [x] 1\n- [x] 1\n", RECS);
  const [one, two] = await Promise.all([logPurchase("Tea", 10), logPurchase("Cake", 10)]);
  assert.deepEqual([one, two], [true, false]);
  assert.doesNotMatch(JSON.stringify(await Purchase.all()), /Cake/);
});

test("a purchase for 2.5 counts 2.5", async t => {
  await setup(t, "- [x] 1\n", RECS, { bought: { 1: { date: "2026-10-01", name: "Tea", price: 2.5 } } });
  assert.equal(await logPurchase("Cake", 3), false);   // 5 − 2.5 = 2.5
  assert.equal(await logPurchase("Gum", 2.5), true);
  assert.equal((await Purchase.find(2)).price, 2.5);
});

test("a purchase costing 1000 is charged in full", async t => {
  await setup(t, "- [x] 3\n", RECS, { bought: { 1: { date: "2026-10-01", name: "Tea", price: 1000 } } });
  assert.equal(await logPurchase("Gum", 1), false);   // 25 − 1000
});

const calendar = day => new CalendarData({
  tasks: taskStore.occurrences, catalog: taskStore.catalog, days: [day], today: day,
});
const orderOn = day => calendar(day).byDay[day].map(e => e.t.id);
const reorder = (day, task, to, after, time) =>
  makeActions({ today: day, model: calendar(day) }).reorder(task, to, after, day, time);

test("sorting a recurring occurrence among one-offs affects only this date", async t => {
  const day = "2026-11-02", other = "2026-11-03";
  const copies = [1, 2, 2, "3 [repeat:: every day]"].map(l => `- [ ] ${l} [due:: ${day}]`);
  copies.push(`- [ ] 1 [due:: ${other}]`, `- [ ] 2 [due:: ${other}]`);
  await setup(t, copies.join("\n"), { 1: { name: "a" }, 2: { name: "b" }, 3: { name: "c" } });
  const [a, b, duplicate, recurring, first, second] = taskStore.occurrences;
  const before = definitions();

  assert.ok(await reorder(day, recurring, a, false));
  assert.deepEqual(orderOn(day), [recurring.id, a.id, b.id, duplicate.id]);
  const current = taskStore.occurrences;
  assert.ok(await reorder(day, current[2], current[3], true));
  assert.deepEqual(orderOn(day), [recurring.id, duplicate.id, a.id, b.id]);
  assert.deepEqual(orderOn(other), [first.id, second.id]);
  assert.deepEqual(definitions(), before);
});

test("moving to an empty group overrides one occurrence and a new repeat inherits its task", async t => {
  const day = "2026-11-02";
  await setup(t, "- [ ] 1 [repeat:: every day] [due:: 2026-11-02]",
    { 1: { name: "walk", daytime: "morning" } });
  const original = taskStore.occurrences[0];

  assert.ok(await reorder(day, original, null, false, "day"));
  assert.equal(taskStore.occurrences[0].daytime, "day");
  assert.equal(await reorder(day, original, null, false, "evening"), false);
  const moved = taskStore.occurrences[0];
  assert.ok(await reorder(day, moved, null, false, "any"));
  const api = { executeToggleTaskDoneCommand: () =>
    "- [ ] 1 [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] 1 [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]" };
  const undo = await TaskOperations.complete(taskStore.occurrences[0], { api });
  const [repeat, done] = taskStore.occurrences;
  assert.equal(repeat.daytime, "morning");
  assert.equal(repeat.record.day_position, null);
  assert.equal(done.daytime, "any");
  assert.equal(done.id, original.id);
  assert.ok(await undo());
  assert.equal(taskStore.occurrences[0].daytime, "any");
});

test("an older undo respects a later sort of a new repeat on its own date", async t => {
  const day = "2026-11-02", next = "2026-11-03";
  await setup(t, "- [ ] 1 [repeat:: every day] [due:: 2026-11-02]\n- [ ] 2 [due:: 2026-11-03]",
    { 1: { name: "walk", daytime: "morning" }, 2: { name: "tea", daytime: "morning" } });
  assert.ok(await reorder(day, taskStore.occurrences[0], null, false, "day"));
  const api = { executeToggleTaskDoneCommand: () =>
    "- [ ] 1 [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] 1 [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]" };
  const undo = await TaskOperations.complete(taskStore.occurrences[0], { api });
  const [repeat, done, tea] = taskStore.occurrences;
  assert.ok(await reorder(next, repeat, tea, true));
  assert.equal(await undo(), false);
  assert.deepEqual(orderOn(next), [tea.id, repeat.id]);
  assert.deepEqual(orderOn(day), [done.id]);
  assert.equal(taskStore.occurrences.find(item => item.id === done.id).daytime, "day");
});

test("moving to another group keeps the child's parent and moving dates keeps the chosen time", async t => {
  const day = "2026-11-02", next = "2026-11-03";
  await setup(t, "- [ ] 1 [due:: 2026-11-02]\n    - [ ] 2 [due:: 2026-11-02]\n- [ ] 3 [due:: 2026-11-02]",
    { 1: { name: "plan", subtasks: [2] }, 2: { name: "tea" },
      3: { name: "walk", daytime: "evening" } });
  const [root, child, walk] = taskStore.occurrences;

  assert.ok(await reorder(day, root, walk, true));
  assert.deepEqual(orderOn(day), [walk.id, root.id, child.id]);
  assert.equal(taskStore.occurrences[1].parentId, root.id);
  const undo = await TaskOperations.schedule(taskStore.occurrences[0], next, false, day);
  const plan = taskStore.occurrences.find(item => item.date === next && !item.parentId);
  assert.equal(plan.daytime, "evening");
  assert.equal(plan.record.day_position, null);
  assert.deepEqual(taskStore.occurrences.filter(item => item.isSkipped).map(item => item.id),
    [root.id, child.id]);
  assert.ok(await undo());
  assert.deepEqual(orderOn(day), [walk.id, root.id, child.id]);
});

test("a corrupt replacement database leaves task creation and the last good task unchanged", async t => {
  const { files } = await setup(t, "- [ ] 1");
  const broken = new Uint8Array([1, 2, 3]).buffer;
  files[DATABASE] = broken;
  await assert.rejects(saveNewTask("stretch", PICK, "- [ ] stretch"));
  assert.equal(taskStore.catalog[0].id, 1);
  assert.equal(files[DATABASE], broken);
});

test("a 🔁 task set to done in the Tasks dialog: both lines get the id, the name stays clean", async t => {
  await setup(t, "- [ ] 1 [repeat:: every day] [due:: 2026-11-02]", { 1: { name: "walk" } });
  const item = taskStore.catalog[0];
  const edited = "- [ ] walk [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] walk [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]";
  await saveTaskEdit(item, await readTaskEdit(item), PICK, edited);
  assert.equal(definitions()[1].name, "walk");
  assert.equal(lines(), "- [ ] 1 [repeat:: every day] [due:: 2026-11-03]\n"
    + "- [x] 1 [repeat:: every day] [due:: 2026-11-02] [completion:: 2026-11-02]");
});

test("a new id includes tasks whose occurrence has only a placeholder definition", async t => {
  await setup(t, "- [ ] 7", { 1: { name: "walk" } });
  await saveNewTask("stretch", PICK, "- [ ] stretch");
  assert.equal(definitions()[8].name, "stretch");
});

test("two new tasks saved at once: two IDs and two inbox cards", async t => {
  await setup(t, "");
  await Promise.all([
    saveNewTask("stretch", PICK, "- [ ] stretch"),
    saveNewTask("read", PICK, "- [ ] read"),
  ]);
  assert.deepEqual(taskStore.catalog.map(t => t.id), [1, 2]);
  assert.deepEqual([...taskStore.records].map(([id, r]) => [id, r.name]), [[1, "stretch"], [2, "read"]]);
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

test("Unschedule counts each started plan on its own day and keeps the other dates", async t => {
  const yesterday = "2026-11-01", today = "2026-11-02", days = [yesterday, today];
  await setup(t, days.map(day => "- [ ] 1 [due:: " + day + "]").join("\n"), { 1: { name: "walk" } });
  const calendar = () => new CalendarData({
    tasks: taskStore.occurrences, catalog: taskStore.catalog, days, today,
  });
  const [old, current] = taskStore.occurrences;

  await makeActions({ today }).unplan(old);
  assert.deepEqual(calendar().byDay[yesterday].map(({ t, kind }) => [t.id, kind, t.skippedOn]),
    [[old.id, "skipped", today]]);
  assert.equal(taskStore.catalog[0].plan.id, current.id);
  const undo = await TaskOperations.unschedule(current);
  assert.deepEqual(calendar().byDay[today].map(({ t, kind }) => [t.id, kind]), [[current.id, "skipped"]]);
  assert.equal(calendar().skipsBy.get(1).count, 2);
  assert.deepEqual(calendar().backlog.map(task => task.id), [1]);
  assert.ok(await undo());
  assert.equal(taskStore.catalog[0].plan.id, current.id);
  assert.equal(calendar().skipsBy.get(1).count, 1);
});

test("removing one plan preserves other dates and history, the last returns one inbox card", async t => {
  const history = "- [x] 1 [completion:: 2026-11-01]";
  const dates = ["2026-11-03", "2026-11-06"];
  const records = { 1: { name: "walk", variants: ["near", "far"], current_variant: "far" } };
  const { io } = await setup(t, [...dates.map(day => "- [ ] 1 [due:: " + day + "]"), history].join("\n"), records);
  const [first, last, done] = taskStore.occurrences;
  assert.equal(first.task, taskStore.catalog[0]);
  assert.equal(first.task, last.task);
  assert.equal(last.task, done.task);
  assert.notEqual(first.id, last.id);
  io.failing = 1;
  await assert.rejects(TaskOperations.unschedule(first), /disk/);
  assert.equal(taskStore.catalog[0].plan?.date ?? null, dates[0]);
  assert.ok(await TaskOperations.unschedule(first));
  assert.equal(taskStore.catalog[0].plan?.date ?? null, dates[1]);
  assert.ok(await TaskOperations.unschedule(last));
  assert.equal(lines(), history);
  assert.equal(taskStore.occurrences[0].id, done.id);
  assert.deepEqual(taskStore.catalog.map(t => [t.id, t.plan]), [[1, null]]);
  assert.deepEqual(definitions(), records);
});

test("archiving Pool keeps its history and protects against stale placement until restored", async t => {
  const records = { 1: { name: "water herbs", pool: true } };
  const history = "- [x] 1 [completion:: 2026-11-01]";
  await setup(t, history, records);
  const task = taskStore.pool[0];
  assert.ok(await archiveTask(task));
  assert.equal(await TaskOperations.schedule(task, "2026-11-04", false), false);
  assert.equal(lines(), history);
  assert.ok(await restoreTask(taskStore.archived[0], null));
  assert.deepEqual(definitions(), records);
});

test("Missed? completes on its own day; Undo restores the original recurring task", async t => {
  try {
    const seen = [], day = "2026-11-01";
    const before = `- [ ] 1 [repeat:: every day] [due:: ${day}]`;
    await setup(t, before, { 1: { name: "walk" } });
    const task = taskStore.occurrences[0];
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
    const before = "- [ ] 1 [due:: 2026-11-02]";
    await setup(t, before, { 1: { name: "walk" } });
    await makeActions({ today: "2026-11-02" }).place(taskStore.occurrences[0], "2026-11-05", false);
    assert.equal(lines(), "- [ ] 1 [due:: 2026-11-05]\n- [-] 1 [due:: 2026-11-02] [cancelled:: 2026-11-02]");
    assert.equal(parts[0], "↪ Nov 5 walk  ");
    await parts[1].onclick();
    assert.equal(lines(), before);
  } finally { delete globalThis.document; }
});

test("placing a repeat in the past after Tasks is switched off keeps it open and explains why", async t => {
  const parent = "- [ ] 1 [repeat:: every week] [due:: 2026-11-02]";
  const child = "    - [ ] 2 [due:: 2026-11-02]";
  const records = { 1: { name: "Training", recurrence_rule: "every week", subtasks: [2] }, 2: { name: "Stretch" } };
  for (const line of [0, 1]) {
    const before = [parent, child].join("\n");
    await setup(t, before, records);
    const registry = app.plugins.plugins;
    const api = { executeToggleTaskDoneCommand() { throw new Error("used disabled Tasks"); } };
    registry["obsidian-tasks-plugin"] = { apiV1: api };
    const actions = makeActions({ today: "2026-11-02", TASKS: api });
    delete registry["obsidian-tasks-plugin"];
    assert.ok(!await actions.place(taskStore.occurrences[line], "2026-11-01", true));
    assert.match(Notice.last, /Enable.*Tasks/);
    assert.equal(lines(), before);
    assert.deepEqual(definitions(), records);
  }
});

test("with Tasks off a one-off can still be completed in the past and a repeat scheduled ahead", async t => {
  notices();
  try {
    const repeat = "- [ ] 1 [repeat:: every week] [due:: 2026-11-03]";
    const once = "- [ ] 2 [due:: 2026-11-02]";
    await setup(t, [repeat, once].join("\n"), { 1: {}, 2: {} });
    const actions = makeActions({ today: "2026-11-02" });
    const [training, walk] = taskStore.occurrences;
    assert.ok(await actions.place(walk, "2026-11-01", true));
    assert.ok(await actions.place(training, "2026-11-04", false));
    assert.equal(lines(), "- [ ] 1 [repeat:: every week] [due:: 2026-11-04]\n"
      + "- [x] 2 [due:: 2026-11-02] [completion:: 2026-11-01]");
  } finally { delete globalThis.document; }
});

test("archiving a partially finished group keeps completed history and schedules all children for the new date", async t => {
  const parent = "- [ ] 1 [repeat:: every week] [due:: 2026-12-04]";
  const workout = "    - [ ] 2 [due:: 2026-12-04]";
  const hair = "    - [x] 3 [due:: 2026-12-04] [completion:: 2026-12-04]";
  const separate = "- [ ] 3 [due:: 2026-12-06]";
  const records = { 1: { name: "Физуха", subtasks: [2, 3] },
    2: { name: "Тренировка" }, 3: { name: "Помыть голову" } };
  await setup(t, [parent, workout, hair, separate].join("\n"), records);
  assert.ok(await archiveTask(taskStore.occurrences[0]));
  assert.equal(lines(), [hair.trimStart(), separate].join("\n"));
  assert.ok(await restoreTask(taskStore.archived[0], "2026-12-11"));
  assert.equal(lines(), [parent.replace("12-04", "12-11"), workout.replace("12-04", "12-11"),
    "    - [ ] 3 [due:: 2026-12-11]", hair.trimStart(), separate].join("\n"));
});

test("completing an inbox family records the actual day and Undo restores the cards", async t => {
  const today = "2026-11-02";
  await setup(t, "", { 1: { name: "Clean", subtasks: [2] }, 2: { name: "Sweep" } });
  const calendar = () => new CalendarData({
    tasks: taskStore.occurrences, catalog: taskStore.catalog, days: [today], today,
  });
  assert.deepEqual(calendar().backlog.map(t => t.id), [1, 2]);
  const undo = await TaskOperations.schedule(taskStore.catalog[0], today, true, today);
  assert.deepEqual(taskStore.archived.map(t => t.id), [1, 2]);
  assert.deepEqual(calendar().byDay[today].map(({ t, kind }) => [t.taskId, t.date, kind]),
    [[1, null, "done"], [2, null, "done"]]);
  assert.ok(await undo());
  assert.deepEqual(calendar().backlog.map(t => t.id), [1, 2]);
});

test("pausing from Pool targets the earliest plan and Undo restores its ID", async t => {
  const next = "- [ ] 139 [repeat:: every week] [due:: 2026-11-04]";
  const first = "- [ ] 139 [repeat:: every week] [due:: 2026-11-03]";
  await setup(t, [next, first].join("\n"), { 139: { name: "Training", pool: true } });
  const [later, earlier] = taskStore.occurrences;
  assert.equal(taskStore.pool[0].plan, earlier);
  const undo = await TaskOperations.pauseOrResume(taskStore.pool[0], "2026-11-02");
  assert.equal(taskStore.pool[0].plan.id, later.id);
  assert.equal(lines(), next);
  assert.ok(await undo());
  assert.equal(taskStore.pool[0].plan.id, earlier.id);
  assert.equal(lines(), [next, first].join("\n"));
});

test("pause skips a started day, drops a future plan and resumes from the rule", async t => {
  const today = "2026-11-02";
  for (const date of ["2026-11-01", today, "2026-11-03"]) {
    await setup(t, "- [ ] 1 [repeat:: every week on Friday] [due:: " + date + "]", { 1: { name: "Gym" } });
    const undo = await TaskOperations.pauseOrResume(taskStore.occurrences[0], today);
    assert.equal(taskStore.catalog[0].isPaused, true);
    assert.deepEqual(taskStore.occurrences.map(t => [t.date, t.skippedOn]), date > today ? [] : [[date, today]]);
    const resumeUndo = await TaskOperations.pauseOrResume(taskStore.catalog[0], today);
    assert.equal(taskStore.catalog[0].plan?.date ?? null, "2026-11-06");
    assert.ok(await resumeUndo());
    assert.ok(await undo());
    assert.deepEqual(taskStore.occurrences.map(t => [t.date, t.isOpen]), [[date, true]]);
  }
});
