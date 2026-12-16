import "./stubs/dom.mjs";
import { statusOf, lineOf } from "./stubs/task-data.mjs";

import { activeLines } from "./stubs/task-data.mjs";

import { TaskOccurrence } from "#/entities/task/model/taskOccurrence.js";
import { testDatabase } from "./stubs/database.mjs";
import { seedTasks, fixtureGroups } from "./stubs/task-data.mjs";
// Recurring-task writes keep the next variant in SQLite and retain native Tasks lines.
import { test, before as beforeTests } from "node:test";
import assert from "node:assert/strict";
import { archiveTask, Task, TaskOperations, TasksPluginLine } from "#/entities/task/index.js";
import { database } from "#/shared/db/connection.js";
import { DATABASE } from "#/shared/config/index.js";
import { Notice } from "obsidian";

const record = { recurrence_rule: "every week on Monday, Wednesday, Friday when done", name: "Training", variants: ["Core", "Arms"], current_variant: "Core", goal: "workout" };
const rule = "[repeat:: every week on Monday, Wednesday, Friday when done]";
const before = `- [ ] 1 ${rule} [due:: 2026-11-11]`;
const done = `- [x] 1 ${rule} [due:: 2026-11-11] [completion:: 2026-11-11]`;
const next = `- [ ] 1 ${rule} [due:: 2026-11-13]`;
const completed = `${next}\n${done}`;
let taskStore, tick, readTaskEdit, saveTaskEdit, saveNewTask, makeActions;
beforeTests(async () => {
  taskStore = (await import("#/entities/task/index.js")).useTaskStore();
  ({ tick } = await import("#/features/complete-task/index.js"));
  ({ readTaskEdit, saveTaskEdit } = await import("#/features/edit-task/index.js"));
  ({ saveNewTask } = await import("#/features/new-task/index.js"));
  ({ makeActions } = await import("#/pages/calendar/ui/actions.js"));
});
async function setup(t, text = before) {
  const v = await testDatabase(t);
  await seedTasks({ 1: record }, text);
  const api = {
    executeToggleTaskDoneCommand: () => completed,
    editTaskLineModal: async () => completed.replaceAll("] 1 ", "] Training "),
  };
  v.app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: api };
  return { ...v, api, task: taskStore.occurrences[0] };
}
const dates = result => TasksPluginLine.parse(result).map(item => item.dates);
const occurrence = (line, rec) => new TaskOccurrence({ ...dates(line)[0], id: 5, task_id: 1 }, new Task(rec, 1));
const rec = () => taskStore.records.get(1);
const currentLines = () => activeLines().join("\n");
const update = patch => TaskOperations.transaction(tables => {
  tables.setRecord(1, { ...tables.record(1), ...patch });
  return true;
});
const replaceLines = text => TaskOperations.transaction(tables => {
  tables.replace(TaskOccurrence.all(), fixtureGroups(text ? text.split("\n") : [], TaskOccurrence.all()));
  return true;
});

test("without an explicit selection the first variant is current until completion", () => {
  const task = new Task({ name: "Training", variants: ["Arms", "Core"] }, 1);
  assert.equal(task.text, "Training · Arms");
  assert.equal(task.nextVariantAfter([{ date: "2026-11-11", completed_on: "2026-11-11" }]), "Core");
  assert.equal(task.currentVariant, "Arms");
});

test("The completion chooses the next variant, wrapping at the end", () => {
  assert.equal(new Task(record).nextVariantAfter(dates(completed)), "Arms");
  assert.equal(new Task({ ...record, current_variant: "Arms" }).nextVariantAfter(dates(completed)), "Core");
  assert.equal(new Task({ ...record, variants: ["Core", "Arms", "Legs"], current_variant: "Arms" }).nextVariantAfter(dates(completed)), "Legs");
  assert.throws(() => new Task({ ...record, current_variant: "Missing" }).nextVariantAfter(dates(completed)), /variant/i);
});

test("Skip, reopening and date edits preserve the queue", async t => {
  const v = await setup(t);
  await makeActions({ today: "2026-11-11", TASKS: v.api }).skip(v.task);
  assert.equal(rec().current_variant, "Core");
  assert.equal(currentLines(), TasksPluginLine.skipLines(completed));
  assert.equal(new Task(record).nextVariantAfter(dates(before)), null);
  assert.equal(new Task(record).nextVariantAfter(dates(next)), null);
});

test("moving a recurring occurrence keeps only the chosen open date, its queue and guarded Undo", async t => {
  for (const today of ["2026-11-10", "2026-11-11", "2026-11-12"]) {
    const v = await setup(t);
    const actions = makeActions({ today, TASKS: v.api });
    await actions.place(v.task, "2026-11-13", false);
    const skipped = before.replace("[ ]", "[-]") + ` [cancelled:: ${today}]`;
    assert.equal(currentLines(), today < "2026-11-11" ? next : `${next}\n${skipped}`);
    assert.deepEqual(rec(), record);
    await Notice.last.querySelector("button").onclick();
    assert.equal(currentLines(), before);
  }
});

test("Tick preserves native Tasks output and changes the queue; undo restores both once", async t => {
  const v = await setup(t);
  const originalId = v.task.id;
  await database.write(db => {
    db.run(`CREATE TRIGGER preserve_training BEFORE UPDATE OF name, variants, recurrence_rule ON tasks
      BEGIN SELECT RAISE(ABORT, 'Rotation touched training settings'); END;
      CREATE TRIGGER preserve_plan BEFORE UPDATE OF task_id, date ON task_occurrences
      BEGIN SELECT RAISE(ABORT, 'Completion touched the plan'); END;
      CREATE TRIGGER preserve_occurrence BEFORE DELETE ON task_occurrences WHEN OLD.id = ${originalId}
      BEGIN SELECT RAISE(ABORT, 'Undo discarded the original plan'); END;`);
    return true;
  });
  await tick(v.task);
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Arms");
  const undo = Notice.last.querySelector("button").onclick;
  await undo(); await undo();
  assert.equal(currentLines(), before);
  assert.deepEqual(rec(), record);
});

test("Later log edits or queue edits prevent undo from changing the saved completion or queue", async t => {
  let v = await setup(t);
  await tick(v.task);
  let undo = Notice.last.querySelector("button").onclick;
  await replaceLines(completed.replace("2026-11-13", "2026-11-16"));
  await undo();
  assert.equal(currentLines(), completed.replace("2026-11-13", "2026-11-16"));
  assert.equal(rec().current_variant, "Arms");
  v = await setup(t); await tick(v.task);
  undo = Notice.last.querySelector("button").onclick;
  await update({ current_variant: "Core" });
  await undo();
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Core");
});

test("A failed save rolls back completion; failed undo restores completion and can be retried", async t => {
  let v = await setup(t); v.io.failing = 1;
  await assert.rejects(() => tick(v.task), /disk/);
  assert.equal(currentLines(), before);
  assert.equal(rec().current_variant, "Core");
  v = await setup(t); await tick(v.task);
  const undo = Notice.last.querySelector("button").onclick;
  v.io.failing = 1;
  await assert.rejects(() => undo(), /disk/);
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Arms");
  await undo();
  assert.equal(currentLines(), before);
  assert.equal(rec().current_variant, "Core");
});

test("A failed save and two simultaneous clicks cannot advance the queue twice", async t => {
  let v = await setup(t);
  v.io.failing = 1;
  await assert.rejects(() => tick(v.task), /disk/);
  assert.equal(rec().current_variant, "Core");
  v = await setup(t);
  await Promise.all([tick(v.task), tick(v.task)]);
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Arms");
});

test("Backdated calendar completion keeps Wednesday and advances the same queue", async t => {
  const v = await setup(t);
  await makeActions({ today: "2026-11-11", TASKS: v.api }).place(v.task, "2026-11-10", true);
  assert.equal(new TasksPluginLine(currentLines().split("\n")[0]).date, "2026-11-11");
  assert.equal(rec().current_variant, "Arms");
});

test("Another open occurrence or stale completion cannot start an extra chain", async t => {
  let v = await setup(t, `${before}\n${next}`);
  await tick(v.task);
  assert.match(Notice.last, /another open copy/);
  assert.equal(currentLines(), `${before}\n${next}`);
  assert.equal(rec().current_variant, "Core");
  v = await setup(t); await replaceLines(done);
  await tick(v.task);
  assert.equal(currentLines(), done);
  assert.equal(rec().current_variant, "Core");
});

test("a corrupt database replacement keeps the previous completion and queue", async t => {
  const v = await setup(t);
  v.files[DATABASE] = new Uint8Array([1, 2, 3]).buffer;
  await assert.rejects(tick(v.task));
  assert.equal(currentLines(), before);
  assert.deepEqual(rec(), record);
});

test("Open tasks use the current name; training history always uses the common name", () => {
  assert.equal(new Task(record).text, "Training · Core");
  assert.equal(new Task({ ...record, current_variant: "Arms" }).text, "Training · Arms");
  assert.equal(occurrence(done, record).text, "Training");
  assert.equal(occurrence(done, { ...record, current_variant: "Arms" }).text, "Training");
  assert.equal(occurrence(TasksPluginLine.skipLines(done), record).text, "Training");
});

test("Task editing reads disk values and saves the selected variant in SQLite", async t => {
  const v = await setup(t, `${before}\n${done}`);
  await update({ area: "body" });
  const read = await readTaskEdit(v.task);
  assert.equal(read.line, before.replace("] 1 ", "] Training "));
  assert.equal(read.record.name, "Training");
  assert.equal(read.preset.area, "body");
  assert.equal(read.preset.current_variant, "Core");
  assert.equal(read.variants, true);

  await saveTaskEdit(v.task, read, { ...read.preset, current_variant: "Arms" }, read.line);
  assert.equal(currentLines(), `${before}\n${done}`);
  assert.equal(rec().current_variant, "Arms");
  assert.equal(rec().name, "Training");
});

test("An invalid variant selection keeps the native task and its saved definition together", async t => {
  const v = await setup(t);
  const read = await readTaskEdit(v.task);
  const picked = { ...read.preset, current_variant: "Missing" };

  await saveTaskEdit(v.task, read, picked, completed.replaceAll("] 1 ", "] Training "));
  assert.equal(Notice.last, "Choose the next variant");
  assert.equal(currentLines(), before);
  assert.deepEqual(rec(), record);
});

test("Completion in the editor rotates from its selected variant", async t => {
  const v = await setup(t);
  const read = await readTaskEdit(v.task);
  const pick = { ...read.preset, current_variant: "Arms" };

  await saveTaskEdit(v.task, read, pick, completed.replaceAll("] 1 ", "] Training "));
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Core");
});

test("Cancellation, concurrent edits and a failed task save preserve the occurrence and the queue", async t => {
  const v = await setup(t);
  let read = await readTaskEdit(v.task);
  const pick = { ...read.preset, current_variant: "Arms" };
  const edited = completed.replaceAll("] 1 ", "] Training ");

  await saveTaskEdit(v.task, read, pick, "");
  assert.equal(currentLines(), before);
  assert.deepEqual(rec(), record);
  await update({ variants: ["Core", "Legs"] });
  await saveTaskEdit(v.task, read, pick, edited);
  assert.equal(currentLines(), before);
  assert.deepEqual(rec().variants, ["Core", "Legs"]);

  await update(record);
  read = await readTaskEdit(v.task);
  v.io.failing = 1;
  await assert.rejects(() => saveTaskEdit(v.task, read, pick, edited), /disk/);
  assert.equal(currentLines(), before);
  assert.deepEqual(rec(), record);
});

test("Pool editing uses a null line and saves the name and variant without Tasks", async t => {
  const v = await setup(t);
  await update({ pool: true });
  const poolTask = taskStore.pool[0];
  delete v.app.plugins.plugins["obsidian-tasks-plugin"];
  const read = await readTaskEdit(poolTask);

  assert.equal(read.line, null);
  assert.equal(read.variants, true);
  assert.equal(read.preset.name, "Training");
  await saveTaskEdit(poolTask, read, { ...read.preset, name: "Workout", current_variant: "Arms" }, null);
  assert.equal(currentLines(), before);
  assert.equal(rec().name, "Workout");
  assert.equal(rec().current_variant, "Arms");
});

test("Reading an edit rejects a task whose original occurrence changed or was deleted", async t => {
  const v = await setup(t);
  await replaceLines(done);
  assert.equal(await readTaskEdit(v.task), null);
  await replaceLines("");
  assert.equal(await readTaskEdit(v.task), null);
});

test("Creating a recurring task already done advances its queue once", async t => {
  await testDatabase(t);
  await saveNewTask("Training", { variants: ["Core", "Arms"], current_variant: "Arms", difficulty: "easy", area: "body" },
    completed.replaceAll("] 1 ", "] Training "));
  assert.equal(currentLines(), completed);
  assert.equal(rec().current_variant, "Core");
});

test("dated workouts alternate before completion and keep their order after completion and Undo", async t => {
  const v = await setup(t, "");
  await update({ recurrence_rule: null, variants: ["Legs", "Arms"], current_variant: "Arms" });
  const plan = day => saveNewTask("Training", {}, `- [ ] Training [due:: ${day}]`, 1);
  const sunday = "2026-12-13", wednesday = "2026-12-16", friday = "2026-12-18";
  const labels = () => Object.fromEntries(taskStore.occurrences.filter(t => t.isOpen)
    .map(t => [t.date, t.text]));
  await plan(sunday);
  await plan(friday);
  await plan(wednesday);
  const planned = { [sunday]: "Training · Arms", [wednesday]: "Training · Legs", [friday]: "Training · Arms" };
  assert.deepEqual(labels(), planned);
  assert.equal(rec().current_variant, "Arms");

  v.api.executeToggleTaskDoneCommand = line => line.replace("[ ]", "[x]") + ` [completion:: ${sunday}]`;
  await tick(taskStore.occurrences.find(t => t.date === sunday));
  assert.equal(rec().current_variant, "Legs");
  assert.deepEqual(labels(), { [wednesday]: planned[wednesday], [friday]: planned[friday] });
  await Notice.last.querySelector("button").onclick();
  assert.deepEqual(labels(), planned);
});

test("A failed new-task save leaves the previous log and queue intact", async t => {
  const v = await setup(t, done); v.io.failing = 1;
  await assert.rejects(() => saveNewTask("Training", { ...record, current_variant: "Arms" }, completed.replaceAll("] 1 ", "] Training ")), /disk/);
  assert.equal(currentLines(), done);
  assert.deepEqual(rec(), record);
});

test("Task window updates next variants and stays open for invalid picks", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const { openWindow } = await import("#/shared/ui/Window/index.ts");
  const { TaskWindow } = await import("#/entities/task/index.js");
  const windows = testWindows();

  try {
    const result = openWindow(TaskWindow, {
      preset: { variants: ["Core", "Arms"], current_variant: "Core" },
    });
    const w = await windows.next();
    await w.wrapper.get(".ui-foldable-panel__toggle").trigger("click");
    const names = w.wrapper.find("textarea");
    const choose = label => w.wrapper.get(`button[title="${label}"]`).trigger("click");

    assert.equal(w.title, "✦ Edit task");
    assert.equal(w.wrapper.get(".ui-window__submit").text(), "Next →");
    await names.setValue("Core\nCore");
    await w.submit();
    assert.equal(Notice.last, "Each variant needs a different name");
    assert.deepEqual(windows.all, [w]);
    assert.equal(names.element.value, "Core\nCore");

    await names.setValue("Legs\nArms");
    await w.submit();
    assert.equal(Notice.last, "Choose the next variant");
    assert.deepEqual(windows.all, [w]);
    assert.equal(w.wrapper.find('button[title="Core"]').exists(), false);

    await names.setValue("Core\nArms");
    await choose("Arms");
    await w.submit();
    const pick = await result;
    assert.deepEqual(pick.variants, ["Core", "Arms"]);
    assert.equal(pick.current_variant, "Arms");
  } finally { windows.restore(); }
});


test("Two backdated clicks on an unchanged upcoming date advance the queue only once", async t => {
  const v = await setup(t);
  const actions = makeActions({ today: "2026-11-11", TASKS: v.api });
  await Promise.all([actions.place(v.task, "2026-11-10", true), actions.place(v.task, "2026-11-10", true)]);
  assert.equal(rec().current_variant, "Arms");
  assert.equal(currentLines().split("\n").filter(l => new TasksPluginLine(l).isDone).length, 1);
});

test("a newer database arriving during completion wins and the pending change rolls back", async t => {
  const v = await setup(t);
  const original = v.image();
  await update({ current_variant: "Arms", sticker: { path: "Assets/new.webp" } });
  const newer = v.image();
  v.files[DATABASE] = original;
  await database.refresh();

  const read = v.app.vault.readBinary;
  let reads = 0;
  v.app.vault.readBinary = file => {
    if (++reads === 2) v.files[DATABASE] = newer;
    return read(file);
  };
  await assert.rejects(tick(v.task), /changed during save/);
  await database.refresh();
  assert.equal(currentLines(), before);
  assert.equal(rec().current_variant, "Arms");
  assert.deepEqual(rec().sticker, { id: 1, path: "Assets/new.webp" });
});

async function setupSubtasks(t, records = { 1: record }, lines = [before]) {
  const { app } = await testDatabase(t);
  const api = { editTaskLineModal: async line => line };
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: api };
  await seedTasks(records, lines.join("\n"));
  return api;
}

test("edit a parent: search by name, add and remove its subtask and undo", async t => {
  const { editTask } = await import("#/features/edit-task/index.js");
  const { Search } = await import("#/shared/ui/Search/index.ts");
  const { testWindows } = await import("./stubs/windows.mjs");
  const text = before + "\n- [ ] 2 [due:: 2026-11-13]";
  const records = {
    1: record, 2: { name: "Помыть голову" }, 3: { name: "Плавание" },
  };
  await setupSubtasks(t, records, text.split("\n"));
  const windows = testWindows();
  t.after(() => windows.restore());
  const original = Search.pick;
  t.after(() => { Search.pick = original; });
  Search.pick = async (_app, _placeholder, find) => {
    assert.deepEqual(find("Training"), []);
    assert.deepEqual(find("помыть").map(choice => choice.id ?? choice.name), [2, "помыть"]);
    return find("помыть")[0];
  };
  for (const adding of [true, false]) {
    const editing = editTask(taskStore.occurrences[0]);
    const form = await windows.next();
    if (adding) await form.wrapper.get('[aria-label="From tasks"]').trigger("click");
    const links = form.wrapper.findAll(".ui-field").find(row => row.text().includes("Subtasks"));
    const button = adding ? links.get("button") : links.get('[aria-label="Remove link · Помыть голову"]');
    await button.trigger("click");
    if (!adding) await form.wrapper.get('[aria-label="Simple"]').trigger("click");
    await form.submit();
    await editing;
    assert.equal(taskStore.occurrences.some(child => child.taskId === 2 && child.parentId != null), adding);
    assert.deepEqual(taskStore.records.get(1).subtasks ?? [], adding ? [2] : []);
    assert.deepEqual(taskStore.records.get(3), records[3]);
  }
  await Notice.last.querySelector("button").onclick();
  assert.deepEqual(taskStore.records.get(1).subtasks, [2]);
});

test("a new task and its subtasks save and undo together in the calendar and Pool", async t => {
  await setupSubtasks(t);
  for (const pool of [true, false]) {
    let undo;
    const id = await saveNewTask("Swimming", {
      pool, subtasks: [1],
    }, "- [ ] Swimming [due:: 2026-11-14]", null, fn => { undo = fn; });
    assert.ok(id);
    assert.deepEqual(taskStore.records.get(id).subtasks, [1]);
    assert.equal(taskStore.occurrences.some(task => task.date === "2026-11-14"), !pool);
    assert.ok(await undo());
    assert.deepEqual([...taskStore.records.keys()], [1]);
    assert.deepEqual(activeLines(), [before]);
  }
});

test("a new child is a draft until the parent is saved, then shares its day and its undo", async t => {
  const { editTask } = await import("#/features/edit-task/index.js");
  const { Search } = await import("#/shared/ui/Search/index.ts");
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  t.after(() => windows.restore());
  t.mock.method(Search, "pick", async (_app, _title, find) => find("Stretch")[0]);
  await setupSubtasks(t);
  for (const save of [false, true]) {
    const editing = editTask(taskStore.occurrences[0]);
    const parent = await windows.next();
    await parent.wrapper.get('[aria-label="From tasks"]').trigger("click");
    await parent.wrapper.findAll("button").find(b => b.text() === "Choose a task…").trigger("click");
    const child = await windows.next();
    assert.ok(child.wrapper.text().includes("A subtask cannot have subtasks"));
    for (const label of ["Difficulty", "Area"]) {
      const field = child.wrapper.findAll(".ui-field").find(f => f.get(".setting-item-name").text() === label);
      await field.get("button").trigger("click");
    }
    await child.submit();
    assert.ok(parent.wrapper.text().includes("Stretch"));
    assert.deepEqual([...taskStore.records.keys()], [1]);
    if (save) await parent.submit();
    else await parent.close();
    await editing;
    if (save) {
      assert.deepEqual(taskStore.records.get(1).subtasks, [2]);
      assert.equal(taskStore.records.get(2).name, "Stretch");
      assert.deepEqual(activeLines(), [before, "    - [ ] 2 [due:: 2026-11-11]"]);
      assert.ok(await Notice.last.querySelector("button").onclick());
    }
    assert.deepEqual(activeLines(), [before]);
    assert.deepEqual(Object.fromEntries(taskStore.records), { 1: record });
  }
});

test("new dated and Pool parents save drafted children with their parent and undo together", async t => {
  await setupSubtasks(t);
  for (const pool of [false, true]) {
    let undo;
    const name = "Warm up";
    const id = await saveNewTask("Routine", { pool, subtasks: [1, { name, difficulty: "easy", area: "body" }] },
      "- [ ] Routine [due:: 2026-11-14]", null, fn => { undo = fn; });
    const records = Object.fromEntries(taskStore.records);
    const child = [...taskStore.records].find(([, record]) => record.name === name)[0];
    assert.deepEqual(records[id].subtasks, [1, child]);
    assert.equal(taskStore.occurrences.some(task => task.taskId === child && task.date === "2026-11-14" && task.parentId != null), !pool);
    assert.ok(await undo());
    assert.deepEqual(Object.fromEntries(taskStore.records), { 1: record });
    assert.deepEqual(activeLines(), [before]);
  }
});

test("undoing a drafted subtask keeps the parent's original child and date", async t => {
  const all = { 1: { ...record, subtasks: [2] }, 2: { name: "Stretch" } };
  const lines = [before, "    - [ ] 2 [due:: 2026-11-11]"];
  await setupSubtasks(t, all, lines);
  const parent = taskStore.occurrences[0];
  const originalIds = taskStore.occurrences.map(item => item.id);
  const read = await readTaskEdit(parent);
  const draft = { name: "Warm up", difficulty: "easy", area: "body" };
  const undo = await saveTaskEdit(parent, read, { ...read.preset, subtasks: [2, draft] }, read.line);
  assert.equal(taskStore.occurrences.length, 3);
  assert.ok(await undo());
  assert.deepEqual(taskStore.occurrences.map(item => item.id), originalIds);
  assert.deepEqual(activeLines(), lines);
  assert.deepEqual(Object.fromEntries(taskStore.records), all);
});

test("a cycle rejected during a lead edit preserves the native line and all records", async t => {
  const all = { 1: { ...record }, 2: { name: "Swimming", subtasks: [1] } };
  await setupSubtasks(t, all);
  const task = taskStore.occurrences[0];
  const read = await readTaskEdit(task);
  Notice.last = "";
  const undo = await saveTaskEdit(task, read, {
    ...read.preset, subtasks: [2],
  }, "- [ ] Modified [due:: 2026-11-11]");
  assert.ok(!undo);
  assert.match(Notice.last, /A subtask cannot have subtasks/);
  assert.deepEqual(Object.fromEntries(taskStore.records), all);
  assert.deepEqual(activeLines(), [before]);
});

test("a missing subtask at commit rolls back the calendar, draft and Undo together", async t => {
  await setupSubtasks(t);
  const draft = { name: "Warm up", difficulty: "easy", area: "body" };
  let undo;
  Notice.last = "";
  const saved = await saveNewTask("Routine", { subtasks: [draft, 999] },
    "- [ ] Routine [due:: 2026-11-14]", null, action => { undo = action; });

  assert.equal(saved, false);
  assert.match(Notice.last, /Check the subtasks/);
  assert.equal(undo, undefined);
  assert.deepEqual(Object.fromEntries(taskStore.records), { 1: record });
  assert.deepEqual(activeLines(), [before]);
});

test("an archived task cannot be added as a new child", async t => {
  const all = { 1: record, 2: { name: "Swim", archived: true } };
  await setupSubtasks(t, all);
  const task = taskStore.occurrences[0];
  const read = await readTaskEdit(task);
  Notice.last = "";
  const saved = await saveTaskEdit(task, read, { ...read.preset, subtasks: [2] }, read.line);

  assert.ok(!saved);
  assert.match(Notice.last, /Check the subtasks/);
  assert.deepEqual(Object.fromEntries(taskStore.records), all);
  assert.deepEqual(activeLines(), [before]);
});

test("Friday's two child checkboxes complete only their occurrence, advance the repeat and undo together", async t => {
  const friday = "2026-11-13", nextFriday = "2026-11-20", sunday = "2026-11-15";
  const records = { 1: { name: "Физуха", recurrence_rule: "every week on Friday", subtasks: [2, 3] },
    2: { name: "Тренировка", variants: ["Arms", "Legs"], current_variant: "Arms" },
    3: { name: "Помыть голову" } };
  const parent = `- [ ] 1 [repeat:: every week on Friday] [due:: ${friday}]`;
  const hair = `- [ ] 3 [due:: ${sunday}]`;
  const lines = [parent, `    - [ ] 2 [due:: ${friday}]`, `    - [ ] 3 [due:: ${friday}]`, hair];
  const api = await setupSubtasks(t, records, lines);
  api.executeToggleTaskDoneCommand = line => {
    const checked = TasksPluginLine.place(line, friday, true);
    return new TasksPluginLine(line).rule ? line.replace(friday, nextFriday) + "\n" + checked : checked;
  };
  const { tickTask } = await import("#/features/complete-task/index.js");
  for (const manual of [true, false]) {
    let initialUndo;
    if (!manual) {
      initialUndo = await tickTask(taskStore.occurrences[2]);
      assert.deepEqual(taskStore.occurrences.map(task => statusOf(task)), [" ", " ", "x", " "]);
    }
    const undo = await tickTask(taskStore.occurrences[manual ? 0 : 1]);
    assert.deepEqual(taskStore.occurrences.map(task => [task.taskId, statusOf(task), task.date]), [
      [1, " ", nextFriday], [2, " ", nextFriday], [3, " ", nextFriday],
      [1, "x", friday], [2, "x", friday], [3, "x", friday], [3, " ", sunday],
    ]);
    assert.equal(taskStore.records.get(2).current_variant, "Legs");
    assert.ok(await undo());
    if (initialUndo) assert.ok(await initialUndo());
    assert.deepEqual(activeLines(), lines);
    assert.deepEqual(Object.fromEntries(taskStore.records), records);
  }
});

test("washing hair stays done when training is skipped or moved; each action opens the next Friday once", async t => {
  const day = "2026-11-13", next = "2026-11-20", sun = "2026-11-15";
  const base = `- [ ] 1 [repeat:: every week on Friday] [due:: ${day}]`;
  const lines = [base, `    - [ ] 2 [due:: ${day}]`,
    `    - [x] 3 [due:: ${day}] [completion:: ${day}]`, `- [ ] 3 [due:: ${sun}]`];
  const records = { 1: { name: "Физуха", recurrence_rule: "every week on Friday", subtasks: [2, 3] },
    2: { name: "Тренировка" }, 3: { name: "Помыть голову" } };
  for (const action of ["skip", "move"]) {
    await t.test(action, async t => {
      const api = await setupSubtasks(t, records, lines);
      api.executeToggleTaskDoneCommand = line => {
        const checked = TasksPluginLine.place(line, day, true);
        return new TasksPluginLine(line).rule ? line.replace(day, next) + "\n" + checked : checked;
      };
      const actions = makeActions({ today: day, TASKS: api });
      const training = taskStore.occurrences[1];
      assert.ok(training.canSkip);
      if (action === "skip") await actions.skip(training);
      else await actions.place(training, sun, false);
      assert.deepEqual(taskStore.occurrences.filter(t => t.date === day).map(t => [t.taskId, statusOf(t)]),
        [[1, "-"], [2, "-"], [3, "x"]]);
      assert.deepEqual(taskStore.occurrences.filter(t => t.date === next).map(t => [t.taskId, statusOf(t)]),
        [[1, " "], [2, " "], [3, " "]]);
      assert.deepEqual(taskStore.occurrences.filter(t => t.date === sun).map(t => [t.taskId, t.parentId]),
        action === "skip" ? [[3, null]] : [[2, null], [3, null]]);
    });
  }
});

test("add Training to Fitness with an archived child, then finish both active children", async t => {
  const day = "2026-12-09";
  const parent = `- [ ] 214 [repeat:: every week] [due:: ${day}]`;
  const hair = `    - [ ] 66 [due:: ${day}]`;
  const separate = "- [ ] 139 [due:: 2026-12-19]";
  const records = {
    214: { name: "физуха", subtasks: [140, 66] },
    140: { name: "треня(upper only)" },
    66: { name: "помыть голову" }, 139: { name: "Тренировка" },
  };
  const api = await setupSubtasks(t, records, [parent, hair, separate, "- [ ] 140"]);
  assert.ok(await archiveTask(taskStore.catalog.find(task => task.id === 140)));
  const task = taskStore.occurrences[0], read = await readTaskEdit(task);
  const ids = [140, 66, 139];
  const undo = await saveTaskEdit(task, read, { ...read.preset, subtasks: ids }, parent);

  assert.equal(typeof undo, "function");
  assert.deepEqual(taskStore.records.get(214).subtasks, ids);
  assert.deepEqual(activeLines(),
    [parent, hair, `    - [ ] 139 [due:: ${day}]`, separate]);

  api.executeToggleTaskDoneCommand = line => {
    const checked = TasksPluginLine.place(line, day, true);
    return new TasksPluginLine(line).rule ? line.replace(day, "2026-12-16") + "\n" + checked : checked;
  };
  const { tickTask } = await import("#/features/complete-task/index.js");
  for (const n of [1, 2]) assert.ok(await tickTask(taskStore.occurrences[n]));
  assert.deepEqual(taskStore.occurrences.filter(x => x.date === day).map(x => [x.taskId, statusOf(x)]),
    [[214, "x"], [66, "x"], [139, "x"]]);
  assert.deepEqual(taskStore.occurrences.filter(x => x.date === "2026-12-16").map(x => x.taskId),
    [214, 66, 139]);
});

test("the checkbox and its repeating parent use their stored IDs even when descriptions match another task", async t => {
  const { app } = await testDatabase(t);
  const day = "2026-12-11", next = "2026-12-18";
  const source = [
    `- [ ] 140 шагов [repeat:: every week] [due:: ${day}]`,
    `    - [ ] 140 [due:: ${day}]`,
    "- [ ] 140 [due:: 2026-12-15]",
  ];
  await seedTasks({ 7: { name: "Прогулка", subtasks: [9] }, 9: { name: "140 шагов" },
    140: { name: "Другая задача" } }, source.join("\n"), [7, 9, 140]);
  const calls = [];
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: {
    executeToggleTaskDoneCommand(line) {
      calls.push(line);
      return new TasksPluginLine(line).rule
        ? `- [ ] 140 [repeat:: every week] [due:: ${next}]\n- [x] 140 шагов [completion:: ${day}]`
        : `    - [x] 140 [due:: ${day}] [completion:: ${day}]`;
    },
  } };
  const child = taskStore.occurrences[1];
  assert.deepEqual([child.taskId, child.task.name], [9, "140 шагов"]);
  const { tickTask } = await import("#/features/complete-task/index.js");
  const undo = await tickTask(child);
  assert.deepEqual(calls, [`    - [ ] 9 [due:: ${day}]`, `- [ ] 7 [repeat:: every week] [due:: ${day}]`]);
  assert.deepEqual(taskStore.occurrences.map(t => [t.taskId, new TasksPluginLine(lineOf(t)).words, statusOf(t)]), [
    [7, "7", " "], [9, "9", " "], [7, "7", "x"], [9, "9", "x"], [140, "140", " "],
  ]);
  assert.equal(await undo(), true);
  assert.deepEqual(taskStore.occurrences.map(t => [t.taskId, t.date]), [[7, day], [9, day], [140, "2026-12-15"]]);
});

test("create a task with a sticker step, reopen it, cancel or confirm a type change", async t => {
  const { TaskWindow } = await import("#/entities/task/index.js");
  const { openWindow } = await import("#/shared/ui/Window/index.ts");
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  t.after(() => windows.restore());
  await setupSubtasks(t);
  const windowResult = openWindow(TaskWindow, { isNew: true,
    preset: { difficulty: "easy", area: "body" },
    stickers: [{ name: "broom.webp", path: "Assets/broom.webp", url: "/broom.webp" }] });
  const form = await windows.next();
  const mode = (form, label) => form.wrapper.get(`[aria-label="${label}"]`).trigger("click");
  assert.equal(form.wrapper.get(".ui-foldable-panel__toggle").attributes("aria-expanded"), "false");
  await mode(form, "From steps");
  await form.wrapper.findAll("button").find(b => b.text() === "+ Step").trigger("click");
  const step = await windows.next();
  assert.equal(step.wrapper.get(".ui-window__submit").element.disabled, true);
  await step.wrapper.get("input").setValue("  Sweep the floor  ");
  await mode(step, "broom.webp");
  await step.submit();
  assert.equal(form.wrapper.get('img[src="/broom.webp"]').exists(), true);
  await form.submit();
  const id = await saveNewTask("Kitchen", await windowResult, "- [ ] Kitchen [due:: 2026-12-16]");
  const saved = taskStore.records.get(id).steps;
  assert.ok(saved[0].id);
  assert.deepEqual(saved, [{ id: saved[0].id, name: "Sweep the floor", sticker: { id: 1, path: "Assets/broom.webp" } }]);
  const task = taskStore.occurrences.find(task => task.taskId === id);
  const { editTask } = await import("#/features/edit-task/index.js");
  for (const save of [false, true]) {
    const editing = editTask(task);
    const editor = await windows.next();
    assert.equal(editor.wrapper.get('[aria-label="From steps"]').attributes("aria-pressed"), "true");
    await mode(editor, "Simple");
    await (await windows.next()).close();
    assert.ok(editor.wrapper.text().includes("Sweep the floor"));
    await mode(editor, "Simple");
    await (await windows.next()).submit();
    if (save) await editor.submit();
    else await editor.close();
    await editing;
    assert.deepEqual(taskStore.records.get(id).steps ?? [], save ? [] : saved);
  }
  assert.ok(await Notice.last.querySelector("button").onclick());
  assert.deepEqual(taskStore.records.get(id).steps, saved);
});

test("switching a parent to steps confirms unlinking and keeps the child definition", async t => {
  const { editTask } = await import("#/features/edit-task/index.js");
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  t.after(() => windows.restore());
  await setupSubtasks(t, { 1: { ...record, subtasks: [2] }, 2: { name: "Stretch", pool: true } },
    [before, "    - [ ] 2 [due:: 2026-11-11]"]);
  const childId = taskStore.occurrences.find(task => task.taskId === 2).id;
  const editing = editTask(taskStore.occurrences[0]);
  const form = await windows.next();
  const switchType = () => form.wrapper.get('[aria-label="From steps"]').trigger("click");
  await switchType();
  const warning = await windows.next();
  assert.match(warning.title, /Unlink/);
  await warning.wrapper.findAll("button").find(button => button.text() === "Cancel").trigger("click");
  assert.ok(form.wrapper.text().includes("Stretch"));
  await switchType();
  await (await windows.next()).submit();
  await form.submit();
  await editing;
  assert.equal(taskStore.records.get(1).composition_mode, "steps");
  assert.deepEqual(taskStore.records.get(2), { name: "Stretch", pool: true });
  const child = taskStore.occurrences.find(task => task.taskId === 2);
  assert.equal(child.id, childId);
  assert.equal(child.date, "2026-11-11");
  assert.equal(child.parentId, null);
  assert.ok(await Notice.last.querySelector("button").onclick());
  assert.deepEqual(taskStore.records.get(1).subtasks, [2]);
});
