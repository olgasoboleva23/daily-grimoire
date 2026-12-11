import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
// Recurring-task writes keep the next variant in JSON and retain native Tasks lines.
import { test, before as beforeTests } from "node:test";
import assert from "node:assert/strict";
import { Task, startTasks, taskDatabase, taskLine } from "#/entities/task/index.js";
import { vault } from "./stubs/vault.mjs";
import { MASTER, TASK_RECORDS } from "#/shared/config/index.js";
import { Component, Notice } from "obsidian";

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

async function setupSubtasks(t, records = { t1: record }, lines = [before]) {
  const { app, files } = vault();
  const plugin = new Component();
  plugin.app = app;
  const storeBinary = (path, data) => { files[path] = data; };
  Object.assign(app.vault, {
    on: () => ({ off() {} }),
    createBinary: storeBinary,
    modifyBinary: (file, data) => storeBinary(file.path, data),
    readBinary: file => files[file.path],
  });
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: { editTaskLineModal: async line => line } };
  await startTasks(plugin);
  t.after(() => plugin.unload());
  await taskDatabase.write(tables => {
    for (const [id, rec] of Object.entries(records)) tables.setRecord(id, rec);
    tables.replace([], lines);
    return true;
  });
}

test("edit a parent: search by name, add and remove its subtask and undo", async t => {
  const { editTask } = await import("#/features/edit-task/index.js");
  const { Search } = await import("#/shared/ui/Search/index.ts");
  const { testWindows } = await import("./stubs/windows.mjs");
  const text = before + "\n- [ ] t2 [due:: 2026-11-13]";
  const records = {
    t1: record, t2: { name: "Помыть голову", after: "t3" }, t3: { name: "Плавание" },
  };
  await setupSubtasks(t, records, text.split("\n"));
  const windows = testWindows();
  t.after(() => windows.restore());
  const original = Search.pick;
  t.after(() => { Search.pick = original; });
  Search.pick = async (_app, _placeholder, find) => {
    assert.deepEqual(find("Training"), []);
    assert.deepEqual(find("помыть").map(choice => choice.id ?? choice.name), ["t2", "помыть"]);
    return find("помыть")[0];
  };
  for (const adding of [true, false]) {
    const editing = editTask(taskStore.tasks[0]);
    const form = await windows.next();
    const links = form.wrapper.findAll(".ui-field").find(row => row.text().includes("Подзадачи"));
    const button = adding ? links.get("button") : links.get('[aria-label="Убрать связь · Помыть голову"]');
    await button.trigger("click");
    await form.submit();
    await editing;
    assert.equal(taskStore.tasks.some(child => child.id === "t2" && child.src.parent != null), adding);
    assert.deepEqual(taskStore.records.get("t1").subtasks, adding ? ["t2"] : []);
    assert.deepEqual(taskStore.records.get("t3"), records.t3);
  }
  await Notice.last.querySelector("button").onclick();
  assert.deepEqual(taskStore.records.get("t1").subtasks, ["t2"]);
});

test("a new task and its subtasks save and undo together in the calendar and Pool", async () => {
  for (const pool of [true, false]) {
    const v = setup();
    let undo;
    const id = await saveNewTask("Swimming", {
      pool, subtasks: ["t1"],
    }, "- [ ] Swimming [due:: 2026-11-14]", null, fn => { undo = fn; });
    assert.ok(id);
    assert.deepEqual(JSON.parse(v.files[TASK_RECORDS])[id].subtasks, ["t1"]);
    assert.equal(v.files[MASTER].includes("[due:: 2026-11-14]"), !pool);
    assert.ok(await undo());
    assert.equal(rec(v).after ?? null, null);
    assert.deepEqual(Object.keys(JSON.parse(v.files[TASK_RECORDS])), ["t1"]);
    assert.equal(v.files[MASTER], before);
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
    const editing = editTask(taskStore.tasks[0]);
    const parent = await windows.next();
    await parent.wrapper.findAll("button").find(b => b.text() === "Выбрать задачу…").trigger("click");
    const child = await windows.next();
    assert.ok(child.wrapper.text().includes("Для подзадачи нельзя создавать подзадачи"));
    for (const label of ["Difficulty", "Area"]) {
      const field = child.wrapper.findAll(".ui-field").find(f => f.get(".setting-item-name").text() === label);
      await field.get("button").trigger("click");
    }
    await child.submit();
    assert.ok(parent.wrapper.text().includes("Stretch"));
    assert.deepEqual([...taskStore.records.keys()], ["t1"]);
    if (save) await parent.submit();
    else await parent.close();
    await editing;
    if (save) {
      assert.deepEqual(taskStore.records.get("t1").subtasks, ["t2"]);
      assert.equal(taskStore.records.get("t2").name, "Stretch");
      assert.deepEqual(taskStore.tasks.map(task => task.src.raw), [before, "    - [ ] t2 [due:: 2026-11-11]"]);
      assert.ok(await Notice.last.querySelector("button").onclick());
    }
    assert.deepEqual(taskStore.tasks.map(task => task.src.raw), [before]);
    assert.deepEqual(Object.fromEntries(taskStore.records), { t1: record });
  }
});

test("new dated and Pool parents save drafted children with their parent and undo together", async t => {
  await setupSubtasks(t);
  for (const pool of [false, true]) {
    let undo;
    const name = "Warm up";
    const id = await saveNewTask("Routine", { pool, subtasks: ["t1", { name, difficulty: "easy", area: "body" }] },
      "- [ ] Routine [due:: 2026-11-14]", null, fn => { undo = fn; });
    const records = Object.fromEntries(taskStore.records);
    assert.deepEqual(records[id].subtasks, ["t1", "t3"]);
    assert.equal(records.t3.name, name);
    assert.equal(taskStore.tasks.some(task => task.id === "t3" && task.date === "2026-11-14" && task.src.parent != null), !pool);
    assert.ok(await undo());
    assert.deepEqual(Object.fromEntries(taskStore.records), { t1: record });
    assert.deepEqual(taskStore.tasks.map(task => task.src.raw), [before]);
  }
});

test("a cycle rejected during a lead edit preserves the native line and all records", async () => {
  const v = setup();
  const all = { t1: { ...record }, t2: { name: "Swimming", subtasks: ["t1"] } };
  v.files[TASK_RECORDS] = JSON.stringify(all);
  setTaskRecords(all);
  const task = taskStore.tasks[0];
  const read = await readTaskEdit(task);
  const undo = await saveTaskEdit(task, read, {
    ...read.preset, subtasks: ["t2"],
  }, "- [ ] Modified [due:: 2026-11-11]");
  assert.ok(!undo);
  assert.deepEqual(JSON.parse(v.files[TASK_RECORDS]), all);
  assert.equal(v.files[MASTER], before);
});

test("Friday's two child checkboxes complete only their occurrence, advance the repeat and undo together", async () => {
  const friday = "2026-11-13", nextFriday = "2026-11-20", sunday = "2026-11-15";
  const records = { t1: { name: "Физуха", subtasks: ["t2", "t3"] },
    t2: { name: "Тренировка", variants: ["Arms", "Legs"], currVariant: "Arms" },
    t3: { name: "Помыть голову" } };
  const parent = `- [ ] t1 [repeat:: every week on Friday] [due:: ${friday}]`;
  const hair = `- [ ] t3 [due:: ${sunday}]`;
  const before = [parent, `    - [ ] t2 [due:: ${friday}]`, `    - [ ] t3 [due:: ${friday}]`, hair].join("\n");
  for (const manual of [true, false]) {
    const v = setup(before);
    v.files[TASK_RECORDS] = JSON.stringify(records);
    const tasks = () => {
      setMaster(v.files[MASTER]);
      setTaskRecords(JSON.parse(v.files[TASK_RECORDS]));
      return taskStore.tasks;
    };
    v.api.executeToggleTaskDoneCommand = line => {
      const checked = taskLine.place(line, friday, true);
      return new Task(line).isRecurring ? line.replace(friday, nextFriday) + "\n" + checked : checked;
    };
    const { tickTask } = await import("#/features/complete-task/index.js");
    let initialUndo;
    if (!manual) {
      initialUndo = await tickTask(tasks()[2]);
      assert.deepEqual(tasks().map(t => t.status), [" ", " ", "x", " "]);
    }
    const undo = await tickTask(tasks()[manual ? 0 : 1]);
    assert.deepEqual(tasks().map(t => [t.id, t.status, t.date]), [
      ["t1", " ", nextFriday], ["t2", " ", nextFriday], ["t3", " ", nextFriday],
      ["t1", "x", friday], ["t2", "x", friday], ["t3", "x", friday], ["t3", " ", sunday],
    ]);
    assert.equal(JSON.parse(v.files[TASK_RECORDS]).t2.currVariant, "Legs");
    assert.ok(await undo());
    if (initialUndo) assert.ok(await initialUndo());
    assert.equal(v.files[MASTER], before);
    assert.deepEqual(JSON.parse(v.files[TASK_RECORDS]), records);
  }
});

test("washing hair stays done when training is skipped or moved; each action opens the next Friday once", async () => {
  const day = "2026-11-13", next = "2026-11-20", sun = "2026-11-15";
  const base = `- [ ] t1 [repeat:: every week on Friday] [due:: ${day}]`;
  const text = [base, `    - [ ] t2 [due:: ${day}]`,
    `    - [x] t3 [due:: ${day}] [completion:: ${day}]`, `- [ ] t3 [due:: ${sun}]`].join("\n");
  for (const action of ["skip", "move"]) {
    const v = setup(text);
    const records = { t1: { name: "Физуха", subtasks: ["t2", "t3"] },
      t2: { name: "Тренировка" }, t3: { name: "Помыть голову" } };
    v.files[TASK_RECORDS] = JSON.stringify(records);
    setTaskRecords(records);
    v.api.executeToggleTaskDoneCommand = line => {
      const checked = taskLine.place(line, day, true);
      return new Task(line).isRecurring ? line.replace(day, next) + "\n" + checked : checked;
    };
    const actions = makeActions({ today: day, TASKS: v.api });
    const training = taskStore.tasks[1];
    assert.ok(training.canSkip);
    if (action === "skip") await actions.skip(training);
    else await actions.place(training, sun, false);
    setMaster(v.files[MASTER]);
    assert.deepEqual(taskStore.tasks.filter(t => t.date === day).map(t => [t.id, t.status]),
      [["t1", "-"], ["t2", "-"], ["t3", "x"]]);
    assert.deepEqual(taskStore.tasks.filter(t => t.date === next).map(t => [t.id, t.status]),
      [["t1", " "], ["t2", " "], ["t3", " "]]);
    assert.deepEqual(taskStore.tasks.filter(t => t.date === sun).map(t => [t.id, t.src.parent]),
      action === "skip" ? [["t3", undefined]] : [["t2", undefined], ["t3", undefined]]);
  }
});

test("add Training to Fitness with an archived child, then finish both active children", async () => {
  const day = "2026-12-09";
  const parent = `- [ ] t214 [repeat:: every week] [due:: ${day}]`;
  const hair = `    - [ ] t66 [due:: ${day}]`;
  const separate = "- [ ] t139";
  const records = {
    t214: { name: "физуха", subtasks: ["t140", "t66"] },
    t140: { name: "треня(upper only)", archived: ["- [ ] t140"] },
    t66: { name: "помыть голову" }, t139: { name: "Тренировка" },
  };
  const v = setup([parent, hair, separate].join("\n"));
  v.files[TASK_RECORDS] = JSON.stringify(records);
  setTaskRecords(records);
  const t = taskStore.tasks[0], read = await readTaskEdit(t);
  const ids = ["t140", "t66", "t139"];
  const undo = await saveTaskEdit(t, read, { ...read.preset, subtasks: ids }, parent);

  assert.equal(typeof undo, "function");
  assert.deepEqual(JSON.parse(v.files[TASK_RECORDS]).t214.subtasks, ids);
  assert.equal(v.files[MASTER], [parent, hair, `    - [ ] t139 [due:: ${day}]`, separate].join("\n"));

  v.api.executeToggleTaskDoneCommand = line => {
    const checked = taskLine.place(line, day, true);
    return new Task(line).isRecurring ? line.replace(day, "2026-12-16") + "\n" + checked : checked;
  };
  setTaskRecords(JSON.parse(v.files[TASK_RECORDS]));
  const { tickTask } = await import("#/features/complete-task/index.js");
  for (const n of [1, 2]) {
    setMaster(v.files[MASTER]);
    assert.ok(await tickTask(taskStore.tasks[n]));
  }
  setMaster(v.files[MASTER]);
  assert.deepEqual(taskStore.tasks.filter(x => x.date === day).map(x => [x.id, x.status]),
    [["t214", "x"], ["t66", "x"], ["t139", "x"]]);
  assert.deepEqual(taskStore.tasks.filter(x => x.date === "2026-12-16").map(x => x.id),
    ["t214", "t66", "t139"]);
});
