import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
// Recurring-task writes keep the next variant in JSON and retain native Tasks lines.
import { test, before as beforeTests } from "node:test";
import assert from "node:assert/strict";
import { Task, taskLine } from "#/entities/task/index.js";
import { vault } from "./stubs/vault.mjs";
import { MASTER, TASK_RECORDS } from "#/shared/config/index.js";
import { Notice } from "obsidian";

const record = { name: "Training", variants: ["Core", "Arms"], currVariant: "Core", goal: "workout" };
const rule = "[repeat:: every week on Monday, Wednesday, Friday when done]";
const before = `- [ ] t1 ${rule} [due:: 2026-11-11]`;
const done = `- [x] t1 ${rule} [due:: 2026-11-11] [completion:: 2026-11-11]`;
const next = `- [ ] t1 ${rule} [due:: 2026-11-13]`;
const completed = `${next}\n${done}`;
let taskStore, tick, readTaskEdit, saveTaskEdit, saveNewTask, makeActions;
beforeTests(async () => {
  ({ taskStore } = await import("#/entities/task/index.js"));
  ({ tick } = await import("#/features/complete-task/index.js"));
  ({ readTaskEdit, saveTaskEdit } = await import("#/features/edit-task/index.js"));
  ({ saveNewTask } = await import("#/features/new-task/index.js"));
  ({ makeActions } = await import("#/pages/calendar/ui/actions.js"));
});
function setup(text = before) {
  const v = vault({ [MASTER]: text, [TASK_RECORDS]: JSON.stringify({ t1: record }) });
  const api = {
    executeToggleTaskDoneCommand: () => completed,
    editTaskLineModal: async () => completed.replaceAll("t1", "Training"),
  };
  v.app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: api };
  setMaster(text);
  setTaskRecords({ t1: { ...record } });
  return { ...v, api, task: taskStore.tasks[0] };
}
const rec = v => JSON.parse(v.files[TASK_RECORDS]).t1;
const update = (v, patch) => { v.files[TASK_RECORDS] = JSON.stringify({ t1: { ...rec(v), ...patch } }); };
const failRecordsOnce = v => {
  const process = v.app.vault.process;
  let fail = true;
  v.app.vault.process = async (file, fn) => {
    if (file.path === TASK_RECORDS && fail) { fail = false; throw new Error("disk"); }
    return process(file, fn);
  };
};

test("The completion chooses the next JSON variant, wrapping at the end", () => {
  assert.equal(new Task(before, null, record).nextVariantAfter(completed), "Arms");
  assert.equal(new Task(before, null, { ...record, currVariant: "Arms" }).nextVariantAfter(completed), "Core");
  assert.equal(new Task(before, null, { ...record, variants: ["Core", "Arms", "Legs"], currVariant: "Arms" }).nextVariantAfter(completed), "Legs");
  assert.throws(() => new Task(before, null, { ...record, currVariant: "Missing" }).nextVariantAfter(completed), /variant/i);
});

test("Skip, reopening and date edits preserve the queue", async () => {
  const v = setup();
  await makeActions({ today: "2026-11-11", TASKS: v.api }).skip(v.task);
  assert.equal(rec(v).currVariant, "Core");
  assert.equal(v.files[MASTER], taskLine.skipLines(completed));
  assert.equal(new Task(done, null, record).nextVariantAfter(before), null);
  assert.equal(new Task(before, null, record).nextVariantAfter(next), null);
});

test("moving a recurring occurrence keeps only the chosen open date, its queue and guarded Undo", async () => {
  for (const today of ["2026-11-10", "2026-11-11", "2026-11-12"]) {
    const v = setup();
    const actions = makeActions({ today, TASKS: v.api });
    await actions.place(v.task, "2026-11-13", false);
    const skipped = before.replace("[ ]", "[-]") + ` [cancelled:: ${today}]`;
    assert.equal(v.files[MASTER], today < "2026-11-11" ? next : `${next}\n${skipped}`);
    assert.deepEqual(rec(v), record);
    await Notice.last.querySelector("button").onclick();
    assert.equal(v.files[MASTER], before);
  }
});

test("Tick preserves native Tasks output and changes the queue; undo restores both once", async () => {
  const v = setup();
  await tick(v.task);
  assert.equal(v.files[MASTER], completed);
  assert.equal(rec(v).currVariant, "Arms");
  const undo = Notice.last.querySelector("button").onclick;
  await undo(); await undo();
  assert.equal(v.files[MASTER], before);
  assert.deepEqual(rec(v), record);
});

test("Later log edits or queue edits prevent undo from changing either file", async () => {
  let v = setup();
  await tick(v.task);
  let undo = Notice.last.querySelector("button").onclick;
  v.files[MASTER] = completed.replace("2026-11-13", "2026-11-16");
  await undo();
  assert.equal(v.files[MASTER], completed.replace("2026-11-13", "2026-11-16"));
  assert.equal(rec(v).currVariant, "Arms");
  v = setup(); await tick(v.task);
  undo = Notice.last.querySelector("button").onclick;
  update(v, { currVariant: "Core" });
  await undo();
  assert.equal(v.files[MASTER], completed);
  assert.equal(rec(v).currVariant, "Core");
});

test("Record failure rolls back completion; failed undo restores completion and can be retried", async () => {
  let v = setup(); failRecordsOnce(v);
  await assert.rejects(() => tick(v.task), /disk/);
  assert.equal(v.files[MASTER], before);
  assert.equal(rec(v).currVariant, "Core");
  v = setup(); await tick(v.task);
  const undo = Notice.last.querySelector("button").onclick;
  failRecordsOnce(v);
  await assert.rejects(() => undo(), /disk/);
  assert.equal(v.files[MASTER], completed);
  assert.equal(rec(v).currVariant, "Arms");
  await undo();
  assert.equal(v.files[MASTER], before);
  assert.equal(rec(v).currVariant, "Core");
});

test("A log write failure and two simultaneous clicks cannot advance the queue twice", async () => {
  let v = setup();
  const process = v.app.vault.process;
  v.app.vault.process = async (file, fn) => {
    if (file.path === MASTER) throw new Error("log disk");
    return process(file, fn);
  };
  await assert.rejects(() => tick(v.task), /log disk/);
  assert.equal(rec(v).currVariant, "Core");
  v = setup();
  await Promise.all([tick(v.task), tick(v.task)]);
  assert.equal(v.files[MASTER], completed);
  assert.equal(rec(v).currVariant, "Arms");
});

test("Backdated calendar completion keeps Wednesday and advances the same JSON queue", async () => {
  const v = setup();
  await makeActions({ today: "2026-11-11", TASKS: v.api }).place(v.task, "2026-11-10", true);
  assert.equal(new Task(v.files[MASTER].split("\n")[0]).date, "2026-11-11");
  assert.equal(rec(v).currVariant, "Arms");
});

test("Another open occurrence or stale completion cannot start an extra chain", async () => {
  let v = setup(`${before}\n${next}`);
  await tick(v.task);
  assert.match(Notice.last, /another open copy/);
  assert.equal(v.files[MASTER], `${before}\n${next}`);
  assert.equal(rec(v).currVariant, "Core");
  v = setup(); v.files[MASTER] = done;
  await tick(v.task);
  assert.equal(v.files[MASTER], done);
  assert.equal(rec(v).currVariant, "Core");
});

test("A tasks.json that isn't valid JSON: a tick says so and writes nothing", async () => {
  const v = setup();
  v.files[TASK_RECORDS] = "broken";
  await tick(v.task);
  assert.match(Notice.last, /tasks\.json isn't valid JSON/);
  assert.equal(v.files[MASTER], before);
});

test("Open tasks use the current name; training history always uses the common name", () => {
  assert.equal(new Task(before, null, record).text, "Training · Core");
  assert.equal(new Task(before, null, { ...record, currVariant: "Arms" }).text, "Training · Arms");
  assert.equal(new Task(done, null, record).text, "Training");
  assert.equal(new Task(done, null, { ...record, currVariant: "Arms" }).text, "Training");
  assert.equal(new Task(taskLine.skipLines(done), null, record).text, "Training");
});

test("Task editing reads disk values and saves the selected variant in JSON", async () => {
  const v = setup(`${before}\n${done}`);
  update(v, { area: "body" });
  const read = await readTaskEdit(v.task);
  assert.equal(read.line, before);
  assert.equal(read.record.name, "Training");
  assert.equal(read.preset.area, "body");
  assert.equal(read.preset.currVariant, "Core");
  assert.equal(read.variants, true);
  const edited = taskLine.withName(read.line, read.record.name);

  await saveTaskEdit(v.task, read, { ...read.preset, currVariant: "Arms" }, edited);
  assert.equal(v.files[MASTER], `${before}\n${done}`);
  assert.equal(rec(v).currVariant, "Arms");
  assert.equal(rec(v).name, "Training");
});

test("An invalid variant selection keeps the native task and its JSON record together", async () => {
  const v = setup();
  const read = await readTaskEdit(v.task);
  const picked = { ...read.preset, currVariant: "Missing" };

  await saveTaskEdit(v.task, read, picked, completed.replaceAll("t1", "Training"));
  assert.equal(Notice.last, "Choose the next variant");
  assert.equal(v.files[MASTER], before);
  assert.deepEqual(rec(v), record);
});

test("Completion in the editor rotates from its selected variant", async () => {
  const v = setup();
  const read = await readTaskEdit(v.task);
  const pick = { ...read.preset, currVariant: "Arms" };

  await saveTaskEdit(v.task, read, pick, completed.replaceAll("t1", "Training"));
  assert.equal(v.files[MASTER], completed);
  assert.equal(rec(v).currVariant, "Core");
});

test("Cancellation, concurrent edits and a failed task save preserve both files", async () => {
  const v = setup();
  let read = await readTaskEdit(v.task);
  const pick = { ...read.preset, currVariant: "Arms" };
  const edited = completed.replaceAll("t1", "Training");

  await saveTaskEdit(v.task, read, pick, "");
  assert.equal(v.files[MASTER], before);
  assert.deepEqual(rec(v), record);
  update(v, { variants: ["Core", "Legs"] });
  await saveTaskEdit(v.task, read, pick, edited);
  assert.equal(v.files[MASTER], before);
  assert.deepEqual(rec(v).variants, ["Core", "Legs"]);

  update(v, record);
  read = await readTaskEdit(v.task);
  failRecordsOnce(v);
  await assert.rejects(() => saveTaskEdit(v.task, read, pick, edited), /disk/);
  assert.equal(v.files[MASTER], before);
  assert.deepEqual(rec(v), record);
});

test("Pool editing uses a null line and saves the name and variant without Tasks", async () => {
  const v = setup();
  update(v, { pool: true });
  setTaskRecords({ t1: rec(v) });
  const t = taskStore.pool[0];
  delete v.app.plugins.plugins["obsidian-tasks-plugin"];
  const read = await readTaskEdit(t);

  assert.equal(read.line, null);
  assert.equal(read.variants, true);
  assert.equal(read.preset.name, "Training");
  await saveTaskEdit(t, read, { ...read.preset, name: "Workout", currVariant: "Arms" }, null);
  assert.equal(v.files[MASTER], before);
  assert.equal(rec(v).name, "Workout");
  assert.equal(rec(v).currVariant, "Arms");
});

test("Reading an edit rejects a task whose file or original occurrence is gone", async () => {
  const v = setup();
  v.files[MASTER] = done;
  assert.equal(await readTaskEdit(v.task), null);
  delete v.files[MASTER];
  assert.equal(await readTaskEdit(v.task), null);
});

test("Creating a recurring task already done advances its JSON queue once", async () => {
  const { files } = vault({ [MASTER]: "", [TASK_RECORDS]: "{}" });
  await saveNewTask("Training", { variants: ["Core", "Arms"], currVariant: "Arms", difficulty: "easy", area: "body" },
    completed.replaceAll("t1", "Training"));
  assert.equal(files[MASTER], `${completed}\n`);
  assert.equal(JSON.parse(files[TASK_RECORDS]).t1.currVariant, "Core");
});

test("A failed new-task save leaves the previous log and queue intact", async () => {
  const v = setup(done); failRecordsOnce(v);
  await assert.rejects(() => saveNewTask("Training", { ...record, currVariant: "Arms" }, completed.replaceAll("t1", "Training")), /disk/);
  assert.equal(v.files[MASTER], done);
  assert.deepEqual(rec(v), record);
});

test("Task window updates next variants and stays open for invalid picks", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const { openWindow } = await import("#/shared/ui/Window/index.ts");
  const { TaskWindow } = await import("#/entities/task/index.js");
  const windows = testWindows();

  try {
    const result = openWindow(TaskWindow, {
      preset: { variants: ["Core", "Arms"], currVariant: "Core" },
    });
    const w = await windows.next();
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
    assert.equal(pick.currVariant, "Arms");
  } finally { windows.restore(); }
});


test("Two backdated clicks on an unchanged upcoming date advance the queue only once", async () => {
  const v = setup();
  const actions = makeActions({ today: "2026-11-11", TASKS: v.api });
  await Promise.all([actions.place(v.task, "2026-11-10", true), actions.place(v.task, "2026-11-10", true)]);
  assert.equal(rec(v).currVariant, "Arms");
  assert.equal(v.files[MASTER].split("\n").filter(l => new Task(l).isDone).length, 1);
});

test("A record changed during the log write wins and the pending completion is rolled back", async () => {
  const v = setup();
  const process = v.app.vault.process;
  let first = true;
  v.app.vault.process = async (file, fn) => {
    await process(file, fn);
    if (file.path === MASTER && first) { first = false; update(v, { currVariant: "Arms", sticker: "new.webp" }); }
  };
  await tick(v.task);
  assert.equal(v.files[MASTER], before);
  assert.equal(rec(v).currVariant, "Arms");
  assert.equal(rec(v).sticker, "new.webp");
});
