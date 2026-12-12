import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { goals } from "#/entities/goal/model/repository/goals.js";
import { taskDatabase } from "#/entities/task/model/repository/taskDatabase.js";
import { useGoalStore } from "#/entities/goal/index.js";
import { test, before } from "node:test";
import assert from "node:assert/strict";

const goalStore = useGoalStore();

let mount, GoalsWidget;
before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  GoalsWidget = (await import("#/widgets/goals/ui/index.vue")).default;
});

test("Goals: a goal's count, its dots (the page's day ringed), its plan as the tooltip and its minimum line", () => {
  goalStore.goals = { stretch: { name: "Stretch", plan: "5 min", days: [1, 2, 3], min: "1 pose" } };
  setTaskRecords({ t1: { goal: "stretch" } });
  setMaster("- [x] t1 [completion:: 2026-11-02]");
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
  goalStore.goals = {};
  const widget = mount(GoalsCard, { props: { day: "2026-11-03", today: "2026-11-03" } });
  try {
    await widget.get('.ui-card__title-inner + [aria-label="New goal"]').trigger("click");
    assert.equal(windows.all[0].title, "New goal");
    await windows.all[0].close();
  } finally { windows.restore(); widget.unmount(); }
});

test("weekly goals keep their key on edit and reject duplicates and bad reminder times", async t => {
  const { addGoal, saveGoal } = await import("#/entities/goal/index.js");
  await testDatabase(t);
  const values = { key: "read", name: "Read", days: null, perWeek: 3, min: "", plan: "", remind: "17:30" };
  assert.ok(await addGoal(values));
  const before = await goals.get("read");
  assert.equal(before.perWeek, 3);
  assert.equal(await addGoal(values), false);
  assert.equal(await saveGoal("read", { ...values, remind: "24:00" }, before), false);
  assert.deepEqual(await goals.get("read"), before);
  assert.ok(await saveGoal("read", { ...values, days: [1, 5], perWeek: null }, before));
  assert.deepEqual(await goals.get("read"), { name: "Read", days: [1, 5], min: null, plan: null, remind: "17:30" });
});

test("deleting a linked goal asks first and preserves the task's stored key", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const record = { name: "Swim", days: null, perWeek: 2, min: null, plan: null, remind: "18:00" };
  const tasks = { t8: { goal: "swim", name: "Practice" } };
  await testDatabase(t);
  await goals.edit(() => ({ swim: record }));
  await taskDatabase.write(tables => tables.editRecords(() => tasks));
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
    assert.deepEqual(await goals.all(), { swim: record });
    await remove.trigger("click"); await remove.trigger("click");
    await (await windows.next()).submit();
    assert.deepEqual(await goals.all(), {});
    assert.deepEqual(await taskDatabase.read(tables => tables.allRecords()), tasks);
  } finally { windows.restore(); widget.unmount(); }
});

test("goal links are selected by task name, saved with the goal and rolled back on a stale edit", async t => {
  const { Search } = await import("#/shared/ui/Search/index.ts");
  const { openGoal } = await import("#/widgets/goals/ui/openGoal.js");
  const { Goal } = await import("#/entities/goal/index.js");
  const { testWindows } = await import("./stubs/windows.mjs");
  const tasks = {
    t1: { name: "Тренировка" }, t2: { name: "Растяжка", goal: "sport" },
  };
  await testDatabase(t);
  await goals.edit(() => ({ sport: { name: "Спорт" } }));
  await taskDatabase.write(tables => tables.editRecords(() => tasks));
  const windows = testWindows();
  t.after(() => windows.restore());
  const original = Search.pick;
  t.after(() => { Search.pick = original; });
  Search.pick = async (_app, _hint, find, _render, disabled) => {
    const occupied = find("растяж")[0];
    assert.match(occupied.reason, /Уже в цели «Спорт»/);
    assert.equal(disabled(occupied), true);
    const available = find("трен")[0];
    assert.equal(disabled(available), false);
    return available;
  };
  const create = openGoal();
  const form = await windows.next();
  await form.wrapper.findAll("input")[0].setValue("Здоровье");
  await form.wrapper.findAll("input")[1].setValue("health");
  const links = w => w.wrapper.findAll(".ui-field").find(row => row.text().includes("Задачи цели"));
  await links(form).get("button").trigger("click");
  assert.match(links(form).text(), /Тренировка/);
  assert.deepEqual(await taskDatabase.read(tables => tables.allRecords()), tasks);
  await form.submit();
  assert.ok(await create);
  const linked = await taskDatabase.read(tables => tables.allRecords());
  assert.deepEqual(linked, { ...tasks, t1: { ...tasks.t1, goal: "health" } });
  const record = await goals.get("health");
  const editing = openGoal(new Goal(record, "health"));
  const edit = await windows.next();
  await links(edit).get('[aria-label="Убрать связь · Тренировка"]').trigger("click");
  await goals.update("health", current => ({ ...current, name: "Обновлено" }));
  await edit.submit();
  assert.deepEqual(await taskDatabase.read(tables => tables.allRecords()), linked);
  assert.equal(windows.all.length, 1);
  await edit.close();
  await editing;
});
