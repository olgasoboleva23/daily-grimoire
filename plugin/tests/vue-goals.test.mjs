import "./stubs/dom.mjs";
import { TaskDefinition } from "#/entities/task/model/taskDefinition.js";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { seedTasks, setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { tasks as taskTable, goals as goalTable } from "#/shared/db/tables.js";
import { testDatabase } from "./stubs/database.mjs";
import { Goal } from "#/entities/goal/model/goal.js";
import { TaskOperations } from "#/entities/task/operation/task.js";
import { addGoal, saveGoal, useGoalStore } from "#/entities/goal/index.js";
import { test, before } from "node:test";
import assert from "node:assert/strict";

const findGoal = async key => (await Goal.all()).find(goal => goal.key === key).record;
const goalStore = useGoalStore();

let mount, GoalsWidget;
before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  GoalsWidget = (await import("#/widgets/goals/ui/index.vue")).default;
});

test("Goals: a goal's count, its dots (the page's day ringed), its plan as the tooltip and its minimum line", () => {
  goalStore.goals = [new Goal({ id: 1, key: "stretch", name: "Stretch", plan: "5 min", days: [1, 2, 3], min: "1 pose" }, 1)];
  setTaskRecords({ 1: { goal: "stretch" } });
  setMaster("- [x] 1 [completion:: 2026-11-02]");
  const el = mount(GoalsWidget, { props: { day: "2026-11-03", today: "2026-11-04" } }).element;
  assert.equal(el.querySelector(".ui-goal").getAttribute("aria-label"), "5 min");   // the tooltip
  assert.equal(el.querySelector(".ui-goal__count").textContent, "1 of 3 this week");
  assert.deepEqual([...el.querySelectorAll(".ui-goal__dot")].slice(0, 2).map(d => d.className),
    ["ui-goal__dot ui-goal__dot--done", "ui-goal__dot ui-goal__dot--missed ui-goal__dot--sel"]);
  assert.equal(el.querySelector(".ui-goal__min").textContent, "min: 1 pose  ·  done 1× · last 02.11");
});

test("an empty Goals widget opens the new goal window", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { GoalsCard } = await import("#/widgets/goals/index.js");
  goalStore.goals = [];
  const widget = mount(GoalsCard, { props: { day: "2026-11-03", today: "2026-11-03" } });
  try {
    await widget.get('.ui-card__title-inner + [aria-label="New goal"]').trigger("click");
    assert.equal(windows.all[0].title, "New goal");
    await windows.all[0].close();
  } finally { windows.restore(); widget.unmount(); }
});

test("weekly goals keep their key on edit and reject duplicates and bad reminder times", async t => {
  await testDatabase(t);
  const values = { key: "read", name: "Read", days: null, perWeek: 3, min: "", plan: "", remind: "17:30" };
  assert.ok(await addGoal(values));
  const before = await findGoal("read");
  assert.equal(before.perWeek, 3);
  assert.equal(await addGoal(values), false);
  assert.equal(await saveGoal(before.id, { ...values, remind: "24:00" }, before), false);
  assert.deepEqual(await findGoal("read"), before);
  assert.ok(await saveGoal(before.id, { ...values, days: [1, 5], perWeek: null }, before));
  assert.deepEqual(await findGoal("read"), { id: before.id, taskId: null, key: "read", name: "Read", days: [1, 5], perWeek: null, min: null, plan: null, remind: "17:30" });
});

test("deleting a linked goal asks first and preserves the task's stored key", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const record = { name: "Swim", days: null, perWeek: 2, min: null, plan: null, remind: "18:00" };
  const tasks = { 8: { goal: "swim", name: "Practice" } };
  await testDatabase(t);
  await addGoal({ ...record, key: "swim" });
  await seedTasks(tasks);
  window.moment = () => ({ format: () => "2026-10-01" });
  const widget = mount(GoalsWidget, { props: { day: "2026-10-01", today: "2026-10-01" } });
  const windows = testWindows();
  try {
    await widget.get('[aria-label="Edit goal"]').trigger("click");
    const editor = await windows.next();
    assert.equal(editor.title, "Edit goal");
    assert.equal(editor.wrapper.findAll("input")[1].element.readOnly, true);
    const remove = editor.wrapper.get(".ui-del");
    await remove.trigger("click"); await remove.trigger("click");
    await (await windows.next()).close();
    assert.deepEqual(await findGoal("swim"), { id: 1, key: "swim", taskId: 8, ...record });
    await remove.trigger("click"); await remove.trigger("click");
    await (await windows.next()).submit();
    assert.deepEqual(await Goal.all(), []);
    assert.deepEqual(await TaskOperations.read(tables => tables.allRecords()), tasks);
    await addGoal({ key: "swim", ...record, name: "Swim again" });
    const { taskId, linkedTaskId } = await RecordModel.read(() => ({
      linkedTaskId: Goal.select({ id: goalTable.task_id }).get().id,
      taskId: TaskDefinition.select({ id: taskTable.id }).get().id,
    }));
    assert.equal(typeof taskId, "number");
    assert.equal(linkedTaskId, taskId);
    assert.equal((await findGoal("swim")).name, "Swim again");
  } finally { windows.restore(); widget.unmount(); }
});

test("goal links are selected by task name, saved with the goal and rolled back on a stale edit", async t => {
  const { Search } = await import("#/shared/ui/Search/index.ts");
  const { openGoal } = await import("#/widgets/goals/ui/openGoal.js");
  const { Goal } = await import("#/entities/goal/index.js");
  const { testWindows } = await import("./stubs/windows.mjs");
  const tasks = {
    1: { name: "Тренировка" }, 2: { name: "Растяжка", goal: "sport" },
  };
  await testDatabase(t);
  await addGoal({ key: "sport", name: "Спорт", remind: "08:00" });
  await seedTasks(tasks);
  const windows = testWindows();
  t.after(() => windows.restore());
  const original = Search.pick;
  t.after(() => { Search.pick = original; });
  Search.pick = async (_app, _hint, find, _render, disabled) => {
    const occupied = find("растяж")[0];
    assert.match(occupied.reason, /Already linked to “Спорт”/);
    assert.equal(disabled(occupied), true);
    const available = find("трен")[0];
    assert.equal(disabled(available), false);
    return available;
  };
  const create = openGoal();
  const form = await windows.next();
  await form.wrapper.findAll("input")[0].setValue("Здоровье");
  await form.wrapper.findAll("input")[1].setValue("health");
  const links = w => w.wrapper.findAll(".ui-field").find(row => row.text().includes("Goal task"));
  await links(form).get("button").trigger("click");
  assert.match(links(form).text(), /Тренировка/);
  assert.deepEqual(await TaskOperations.read(tables => tables.allRecords()), tasks);
  await form.submit();
  assert.ok(await create);
  const linked = await TaskOperations.read(tables => tables.allRecords());
  assert.deepEqual(linked, { ...tasks, 1: { ...tasks[1], goal: "health" } });
  const record = await findGoal("health");
  const editing = openGoal(new Goal(record, record.id));
  const edit = await windows.next();
  await links(edit).get('[aria-label="Remove link · Тренировка"]').trigger("click");
  await saveGoal(record.id, { key: record.key, name: "Обновлено", remind: record.remind }, record);
  await edit.submit();
  assert.deepEqual(await TaskOperations.read(tables => tables.allRecords()), linked);
  assert.equal(windows.all.length, 1);
  await edit.close();
  await editing;
});
