import { test } from "node:test";
import assert from "node:assert/strict";
import { TaskOccurrence, Task, TasksPluginLine, taskChoices } from "#/entities/task/index.js";

test("two calendar dates share one task and keep independent IDs and history", () => {
  const task = new Task({ name: "gym", difficulty: "medium", area: "body", daytime: "evening",
    goal: "workout", sticker: { id: 1, path: "Assets/fairy.webp" }, recurrence_rule: "every week on Monday, Friday when done" }, 12);
  const first = new TaskOccurrence({ id: 31, task_id: 12, date: "2026-10-28" }, task);
  const second = new TaskOccurrence({ id: 45, task_id: 12, date: "2026-10-30", completed_on: "2026-10-31" }, task);
  assert.equal(first.task, second.task);
  assert.deepEqual([first.id, second.id, first.taskId], [31, 45, 12]);
  assert.equal(first.overdueDays("2026-10-30"), 2);
  assert.equal(second.overdueDays("2026-10-31"), 0);
  assert.equal(second.doneOn, "2026-10-31");
  assert.equal(first.text, "gym");
  assert.ok(first.isOpen && second.isDone && first.task.whenDone);
  assert.deepEqual(first.task.sticker, { id: 1, path: "Assets/fairy.webp" });
  assert.equal(first.task.goal, "workout");
});

test("the editor receives a name and the checkbox receives the stored task ID", () => {
  const row = { date: "2026-11-04", task_id: 12 };
  assert.equal(TasksPluginLine.format("140 шагов", row), "- [ ] 140 шагов [due:: 2026-11-04]");
  assert.equal(TasksPluginLine.format(row.task_id, row), "- [ ] 12 [due:: 2026-11-04]");
});

test("task names ignore checkbox, tags, stickers and native fields", () => {
  assert.equal(Task.nameKey("  - [x] #goal/x Workout ![[cat.png]] [repeat:: every day]"), "workout");
  assert.equal(Task.nameKey("Water plants [due:: 2026-10-01]"), "water plants");
});

test("setDue", () => {
  assert.equal(TasksPluginLine.setDue("- [ ] #⭐easy water plants", "2026-10-26"), "- [ ] #⭐easy water plants [due:: 2026-10-26]");
  assert.equal(TasksPluginLine.setDue("- [ ] call bank [due:: 2026-11-01]", "2026-10-26"), "- [ ] call bank [due:: 2026-10-26]");
  assert.equal(TasksPluginLine.setDue("- [ ] call bank [due:: 2026-10-01]", null), "- [ ] call bank");          // no date
  assert.equal(TasksPluginLine.setDue("not a task", "2026-10-26"), "not a task");
});

test("place", () => {
  assert.equal(TasksPluginLine.place("- [ ] water plants [due:: 2026-10-26]", "2026-10-25", true), "- [x] water plants [due:: 2026-10-26] [completion:: 2026-10-25]");
  assert.equal(TasksPluginLine.place("- [x] call bank [completion:: 2026-10-26]", "2026-10-25", true), "- [x] call bank [completion:: 2026-10-25]");
  assert.equal(TasksPluginLine.place("- [x] call bank [due:: 2026-10-20] [completion:: 2026-10-26]", "2026-10-28", false), "- [ ] call bank [due:: 2026-10-28]");
  assert.equal(TasksPluginLine.place("- [ ] call bank [due:: 2026-10-20]", null, false), "- [ ] call bank");   // back to the backlog
  assert.equal(TasksPluginLine.place("not a task", "2026-10-25", true), "not a task");
});

test("picks, named, unnamed", () => {
  const t = new Task(
    { name: "meditate", difficulty: "easy", area: "mind", daytime: "morning", sticker: { id: 1, path: "Assets/bloom.gif" } });
  assert.deepEqual(t.picks, { difficulty: "easy", area: "mind", daytime: "morning", sticker: { id: 1, path: "Assets/bloom.gif" } });
  const line = "- [x] 7 [repeat:: every week on Monday when done] [due:: 2026-11-02] [completion:: 2026-11-02]";
  const [completed] = TasksPluginLine.parse(line);
  const named = TasksPluginLine.format("meditate daily", completed.dates, completed.rule);
  assert.equal(named, "- [x] meditate daily [repeat:: every week on Monday when done] [due:: 2026-11-02] [completion:: 2026-11-02]");
  const [edited] = TasksPluginLine.parse("- [ ] 140 steps [due:: 2026-11-03]");
  assert.equal(edited.words, "140 steps");
  assert.equal(TasksPluginLine.format(7, edited.dates), "- [ ] 7 [due:: 2026-11-03]");
});

test("resuming a task starts on the first day allowed by its rule", () => {
  const resume = recurrence_rule => new Task({ recurrence_rule }, 7).firstDay("2026-10-27");

  assert.equal(resume("every 3 days when done"), "2026-10-27");
  assert.equal(resume("every week on Monday, Wednesday, Friday when done"), "2026-10-28");
  assert.equal(resume("every week on Tuesday, Thursday"), "2026-10-27");
});

test("backdateDone", () => {
  const ticked = "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-26]";
  assert.equal(TasksPluginLine.backdateDone(ticked, "2026-10-25", "2026-10-26"),
    "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-28]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-25]");
  const fixed = "- [ ] gym [repeat:: every week on Monday] [due:: 2026-11-02]\n- [x] gym [repeat:: every week on Monday] [due:: 2026-10-26] [completion:: 2026-10-26]";
  assert.equal(TasksPluginLine.backdateDone(fixed, "2026-10-25", "2026-10-26"),
    "- [ ] gym [repeat:: every week on Monday] [due:: 2026-11-02]\n- [x] gym [repeat:: every week on Monday] [due:: 2026-10-26] [completion:: 2026-10-25]");   // fixed schedule: next copy stays
  assert.equal(TasksPluginLine.backdateDone("- [x] plain [due:: 2026-10-25] [completion:: 2026-10-26]", "2026-10-25", "2026-10-26"), "- [x] plain [due:: 2026-10-25] [completion:: 2026-10-25]");
});

test("backdating a weekday completion across the weekend agrees with the calendar", () => {
  const nextLine = "- [ ] 1 [repeat:: every weekday when done] [due:: 2026-12-01]";
  const doneLine = "- [x] 1 [repeat:: every weekday when done] [completion:: 2026-11-30]";
  const friday = "2026-11-27", monday = "2026-11-30";
  const calendar = new TasksPluginLine(nextLine).repeatRule.datesBetween(friday, monday);
  const [next, done] = TasksPluginLine.backdateDone(nextLine + "\n" + doneLine, friday, monday).split("\n");

  assert.deepEqual(calendar, [monday]);
  assert.equal(new TasksPluginLine(next).fields.due, calendar[0]);
  assert.equal(new TasksPluginLine(done).doneOn, friday);
});

test("skipLines", () => {
  const ticked = "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-26]";
  const skipped = TasksPluginLine.skipLines(ticked);
  assert.equal(skipped, "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [-] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [cancelled:: 2026-10-26]");
  assert.equal(new TasksPluginLine(skipped.split("\n")[1]).words, new TasksPluginLine(ticked.split("\n")[0]).words);   // still the same task for history
});

test("skipLines of a missed copy: the next one on the first day from today its rule allows, today included", () => {
  const T = l => new TasksPluginLine(l).repeatRule;
  // Tasks moved "every day when done" to tomorrow and the weekday rule to the next Wednesday: from today instead
  assert.equal(TasksPluginLine.skipLines("- [ ] walk [repeat:: every day when done] [due:: 2026-11-08]\n- [x] walk [repeat:: every day when done] [due:: 2026-11-04] [completion:: 2026-11-07]", "2026-11-07"),
    "- [ ] walk [repeat:: every day when done] [due:: 2026-11-07]\n- [-] walk [repeat:: every day when done] [due:: 2026-11-04] [cancelled:: 2026-11-07]");
  assert.equal(TasksPluginLine.skipLines("- [ ] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-11]\n- [x] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-06] [completion:: 2026-11-09]", "2026-11-09"),
    "- [ ] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-09]\n- [-] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-06] [cancelled:: 2026-11-09]");
  // the 1st of a month, a year: the rule's own next stays
  assert.equal(TasksPluginLine.skipLines("- [ ] rent [repeat:: every month on the 1st] [due:: 2026-12-01]\n- [x] rent [repeat:: every month on the 1st] [due:: 2026-11-01] [completion:: 2026-11-07]", "2026-11-07").split("\n")[0],
    "- [ ] rent [repeat:: every month on the 1st] [due:: 2026-12-01]");
  assert.equal(T("- [ ] x [repeat:: every 3 days when done] [due:: 2026-11-01]").firstDay("2026-11-07"), "2026-11-07");
  assert.equal(T("- [ ] x [repeat:: every 2 weeks on Saturday] [due:: 2026-11-01]").firstDay("2026-11-07"), "2026-11-07");
  assert.equal(T("- [ ] x [repeat:: every year] [due:: 2026-11-01]").firstDay("2026-11-07"), null);
});

test("pause depends on open plans, children follow the parent's recurrence", () => {
  const task = new Task({ name: "walk", recurrence_rule: "every day" }, 3);
  assert.equal(task.isPaused, true);
  task.plan = new TaskOccurrence({ id: 9, task_id: 3, date: "2026-10-20" }, task);
  assert.equal(task.isPaused, false);
  assert.ok(task.plan.canSkip && task.plan.isOverdue("2026-10-28"));
  assert.equal(task.plan.isOverdue("2026-10-20"), false);
  const child = new TaskOccurrence({ ...task.plan.record, id: 10, parent: 2 }, task);
  assert.equal(child.rule, null);
  assert.equal(child.canSkip, true);
});

test("taskChoices: one per task, by area, the most done first; the picks of its record", () => {
  const recs = {
    1: { name: "Wash dishes", difficulty: "medium", area: "base", daytime: "evening", sticker: { id: 1, path: "Assets/cat.png" } },
    2: { name: "stretch", difficulty: "easy", area: "body" },
    3: { name: "take out trash", difficulty: "medium", area: "base", pool: true },
  };
  const c = taskChoices([
    "- [x] 1 [completion:: 2026-10-01]", "- [x] 1 [completion:: 2026-10-20]",
    "- [ ] 2 [due:: 2026-11-01]", "- [x] 2 [completion:: 2026-09-01]",
  ].map((line, index) => {
    const id = [1, 1, 2, 2][index];
    return new TaskOccurrence({ id: index+1, task_id: id, ...new TasksPluginLine(line).dates }, new Task(recs[id], id));
  }), new Map(Object.entries(recs).map(([id, rec]) => [Number(id), rec])),
  ["body", "base"]);
  assert.deepEqual(c.map(x => [x.id, x.name, x.area, x.done, x.last]), [
    [2, "stretch", "body", 1, "2026-09-01"],
    [1, "Wash dishes", "base", 2, "2026-10-20"],
    [3, "take out trash", "base", 0, null],
  ]);
  assert.deepEqual(c[1].picks, { difficulty: "medium", area: "base", daytime: "evening", sticker: { id: 1, path: "Assets/cat.png" } });
});

test("numeric descriptions stay ordinary task names", () => {
  assert.equal(new TasksPluginLine("- [ ] 99 [due:: 2026-11-09]").words, "99");
  assert.equal(new TasksPluginLine("- [ ] t12x walk").words, "t12x walk");
});

test("an edit targets its own occurrence even if two dates match", () => {
  const row = { id: 4, task_id: 1, date: "2026-10-28" };
  const item = new TaskOccurrence(row, new Task({ name: "Workout" }, 1));
  assert.ok(TaskOccurrence.matches(item.record, row));
  assert.ok(!TaskOccurrence.matches(item.record, { ...row, id: 5 }));
  assert.ok(!TaskOccurrence.matches(item.record, { ...row, completed_on: row.date }));
  assert.ok(!TaskOccurrence.matches(item.record, { ...row, date: "2026-10-29" }));
});

test("subtask lookup follows indirect links and terminates on a cycle", () => {
  const records = { 1: { subtasks: [2] }, 2: { subtasks: [1, 3] }, 3: {} };
  const recordFor = id => records[id];

  assert.equal(Task.contains(1, 3, recordFor), true);
  assert.equal(Task.contains(1, 4, recordFor), false);
});

test("a pool card shows the task name and area", () => {
  const t = new Task({ name: "take out trash", area: "base", pool: true }, 3);
  assert.ok(t.isPool);
  assert.equal(t.text, "take out trash");
  assert.equal(t.area, "base");
});

test("TasksPluginLine reads a multi-word repeat rule and a date separately", () => {
  const line = new TasksPluginLine("- [ ] 1 [repeat:: every week on Monday, Friday] [due:: 2026-11-09]");
  assert.deepEqual(line.fields,
    { repeat: "every week on Monday, Friday", due: "2026-11-09" });
});

test("TasksPluginLine.format: an open line with its text", () => {
  assert.equal(TasksPluginLine.format(5, {}), "- [ ] 5");
});

test("Task.nameKey: a name's words, lowercased, spaces folded (an id-like name stays a name)", () => {
  assert.equal(Task.nameKey("  Wash   Dishes "), "wash dishes");
  assert.equal(Task.nameKey("12"), "12");
  assert.notEqual(Task.nameKey("12"), Task.nameKey("12 run"));
});

test("a line as Tasks writes it (two spaces between fields): a date set, moved, dropped", () => {
  const l = "- [ ] 61  [repeat:: every day when done]  [due:: 2026-11-10]";
  assert.equal(TasksPluginLine.setDue(l, "2026-11-12"), "- [ ] 61  [repeat:: every day when done] [due:: 2026-11-12]");
  assert.equal(TasksPluginLine.place(l, null, false), "- [ ] 61  [repeat:: every day when done]");
  assert.equal(TasksPluginLine.backdateDone(l, "2026-11-09", "2026-11-10"), "- [ ] 61  [repeat:: every day when done]  [due:: 2026-11-09]");
});
