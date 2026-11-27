import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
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

test("weekly goals keep their key on edit and reject duplicates and bad reminder times", async () => {
  const { addGoal, saveGoal } = await import("#/entities/goal/index.js");
  const { GOALS_JSON } = await import("#/shared/config/index.js");
  const { vault } = await import("./stubs/vault.mjs");
  const { files } = vault();
  const values = { key: "read", name: "Read", days: null, perWeek: 3, min: "", plan: "", remind: "17:30" };
  assert.ok(await addGoal(values));
  const before = JSON.parse(files[GOALS_JSON]).read;
  assert.equal(before.perWeek, 3);
  assert.equal(await addGoal(values), false);
  assert.equal(await saveGoal("read", { ...values, remind: "24:00" }, before), false);
  assert.deepEqual(JSON.parse(files[GOALS_JSON]).read, before);
  assert.ok(await saveGoal("read", { ...values, days: [1, 5], perWeek: null }, before));
  assert.deepEqual(JSON.parse(files[GOALS_JSON]).read, { name: "Read", days: [1, 5], min: null, plan: null, remind: "17:30" });
});

test("deleting a linked goal asks first and preserves the task's stored key", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const { vault } = await import("./stubs/vault.mjs");
  const { GOALS_JSON, TASK_RECORDS } = await import("#/shared/config/index.js");
  const record = { name: "Swim", days: null, perWeek: 2, min: null, plan: null, remind: "18:00" };
  const tasks = { t8: { goal: "swim", name: "Practice" } };
  const { files } = vault({ [GOALS_JSON]: JSON.stringify({ swim: record }), [TASK_RECORDS]: JSON.stringify(tasks) });
  window.moment = () => ({ format: () => "2026-10-01" });
  setTaskRecords(tasks); goalStore.goals = { swim: record };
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
    assert.deepEqual(JSON.parse(files[GOALS_JSON]), { swim: record });
    await remove.trigger("click"); await remove.trigger("click");
    await (await windows.next()).submit();
    assert.deepEqual(JSON.parse(files[GOALS_JSON]), {});
    assert.deepEqual(JSON.parse(files[TASK_RECORDS]), tasks);
  } finally { windows.restore(); widget.unmount(); }
});
