import { test } from "node:test";
import assert from "node:assert/strict";
import { Task, taskLine, taskChoices } from "#/entities/task/index.js";
import { fieldsOf } from "#/shared/lib/lineItem.js";

const T = line => new Task(line);

test("what a line is: its dates from the line, its own part from the record of its id", () => {
  const rec = { name: "gym", difficulty: "medium", area: "body", daytime: "evening", goal: "workout", sticker: "fairy.webp", after: "t3" };
  const t = new Task("- [ ] t12 [repeat:: every week on Monday, Friday when done] [due:: 2026-10-28] [created:: 2026-05-01]", null, rec);
  assert.equal(t.status, " ");
  assert.ok(t.isOpen && !t.isDone && !t.isSkipped);
  assert.equal(t.id, "t12");
  assert.equal(t.rec, rec);
  assert.equal(t.area, "body");
  assert.equal(t.difficulty, "medium");
  assert.equal(t.daytime, "evening");
  assert.equal(t.after, "t3");
  assert.equal(t.goal, "workout");
  assert.equal(t.rule, "every week on Monday, Friday when done");
  assert.ok(t.isRecurring && t.whenDone && !t.isBirthday && !t.isPaused);
  assert.equal(t.date, "2026-10-28");
  assert.equal(t.created, "2026-05-01");
  assert.equal(t.sticker, "fairy.webp");
  assert.equal(t.text, "gym");
  assert.equal(t.key, "t12");
  assert.equal(Task.of({ status: "x", text: "t12 [completion:: 2026-10-29]", rec }).text, "gym");

  const plain = T("- [x] call bank [scheduled:: 2026-10-20] [due:: 2026-10-22] [completion:: 2026-10-21]");
  assert.ok(plain.isDone && !plain.isRecurring);
  assert.equal(plain.date, "2026-10-20");   // an old ⏳ wins
  assert.equal(plain.doneOn, "2026-10-21");
  assert.equal(plain.area, null);
  assert.equal(plain.difficulty, null);
  assert.equal(plain.daytime, null);
  assert.equal(plain.sticker, null);

  assert.ok(T("- [ ] stretch [repeat:: every day] [created:: 2026-05-01]").isPaused);
  assert.ok(T("- [ ] #area/occasions birthday [repeat:: every year] [due:: 2027-04-23]").isBirthday);
  const skipped = T("- [-] stretch [repeat:: every 2 days when done] [due:: 2026-10-28] [cancelled:: 2026-10-28]");
  assert.ok(skipped.isSkipped && !skipped.isOpen && !skipped.isDone);
  assert.equal(skipped.skippedOn, "2026-10-28");
  assert.equal(skipped.rule, "every 2 days when done");
});

test("Task.of wraps a Dataview task", () => {
  const src = { status: "x", text: "#⭐easy walk [completion:: 2026-10-27]", path: "Tasks.md", line: 3 };
  const t = Task.of(src);
  assert.ok(t.isDone);
  assert.equal(t.src, src);
  assert.equal(t.text, "walk");
});

test("key", () => {
  assert.equal(T("#⭐easy #area/base Water plants [due:: 2026-10-01] [completion:: 2026-10-02]").key, "water plants");
  // a raw file line and the task text must give the same key
  assert.equal(T("- [ ] #⭐easy water plants [scheduled:: 2026-10-26]").key, T("#⭐easy water plants").key);
  assert.equal(T("  - [x] Water plants [completion:: 2026-10-02]").key, "water plants");
  assert.equal(T("- [ ] #goal/x workout ![[mikasa.png|28]] [repeat:: every day] [due:: 2026-10-28]").key, "workout");
  assert.equal(new Task("- [-] workout [repeat:: every day] [due:: 2026-10-28] [cancelled:: 2026-10-28]").key, "workout");
});

test("setDue", () => {
  assert.equal(taskLine.setDue("- [ ] #⭐easy water plants", "2026-10-26"), "- [ ] #⭐easy water plants [due:: 2026-10-26]");
  assert.equal(taskLine.setDue("- [ ] call bank [scheduled:: 2026-10-01] [due:: 2026-11-01]", "2026-10-26"), "- [ ] call bank [due:: 2026-10-26]");   // one date: ⏳ goes
  assert.equal(taskLine.setDue("- [ ] call bank [due:: 2026-10-01]", null), "- [ ] call bank");          // no date
  assert.equal(taskLine.setDue("not a task", "2026-10-26"), "not a task");
});

test("place", () => {
  assert.equal(taskLine.place("- [ ] water plants [scheduled:: 2026-10-26]", "2026-10-25", true), "- [x] water plants [scheduled:: 2026-10-26] [completion:: 2026-10-25]");
  assert.equal(taskLine.place("- [x] call bank [completion:: 2026-10-26]", "2026-10-25", true), "- [x] call bank [completion:: 2026-10-25]");
  assert.equal(taskLine.place("- [x] call bank [due:: 2026-10-20] [completion:: 2026-10-26]", "2026-10-28", false), "- [ ] call bank [due:: 2026-10-28]");
  assert.equal(taskLine.place("- [ ] call bank [due:: 2026-10-20]", null, false), "- [ ] call bank");   // back to the backlog
  assert.equal(taskLine.place("not a task", "2026-10-25", true), "not a task");
});

test("picks, named, unnamed", () => {
  const t = new Task("- [ ] t7 [repeat:: every day]", null,
    { name: "meditate", difficulty: "easy", area: "mind", daytime: "morning", sticker: "bloom.gif" });
  assert.deepEqual(t.picks, { difficulty: "easy", area: "mind", daytime: "morning", sticker: "bloom.gif" });
  const line = "- [x] t7 [repeat:: every week on Monday when done] [due:: 2026-11-02] [completion:: 2026-11-02]";
  const named = taskLine.withName(line, "meditate daily");
  assert.equal(named, "- [x] meditate daily [repeat:: every week on Monday when done] [due:: 2026-11-02] [completion:: 2026-11-02]");
  assert.deepEqual(taskLine.fromEditor(named, "t7"), { name: "meditate daily", line });
  assert.deepEqual(taskLine.fromEditor("- [ ] meditate more [due:: 2026-11-03]", "t7"), { name: "meditate more", line: "- [ ] t7 [due:: 2026-11-03]" });
});

test("named on a line without a checkbox gives the line back", () => {
  assert.equal(taskLine.withName("just a note", "x"), "just a note");
});

test("pause / resume", () => {
  const line = "- [ ] mask [repeat:: every 3 days when done] [scheduled:: 2026-10-20] [due:: 2026-10-22] [created:: 2026-05-01]";
  assert.equal(taskLine.pause(line), "- [ ] mask [repeat:: every 3 days when done] [created:: 2026-05-01]");
  assert.equal(taskLine.resume(taskLine.pause(line), "2026-10-27"), "- [ ] mask [repeat:: every 3 days when done] [created:: 2026-05-01] [due:: 2026-10-27]");
  // weekday rule: the next allowed day from today (2026-10-27 is a Tuesday)
  assert.equal(taskLine.resume("- [ ] gym [repeat:: every week on Monday, Wednesday, Friday when done]", "2026-10-27"), "- [ ] gym [repeat:: every week on Monday, Wednesday, Friday when done] [due:: 2026-10-28]");
  assert.equal(taskLine.resume("- [ ] code [repeat:: every week on Tuesday, Thursday]", "2026-10-27"), "- [ ] code [repeat:: every week on Tuesday, Thursday] [due:: 2026-10-27]");
});

test("backdateDone", () => {
  const ticked = "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-26]";
  assert.equal(taskLine.backdateDone(ticked, "2026-10-25", "2026-10-26"),
    "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-28]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-25]");
  const fixed = "- [ ] gym [repeat:: every week on Monday] [due:: 2026-11-02]\n- [x] gym [repeat:: every week on Monday] [due:: 2026-10-26] [completion:: 2026-10-26]";
  assert.equal(taskLine.backdateDone(fixed, "2026-10-25", "2026-10-26"),
    "- [ ] gym [repeat:: every week on Monday] [due:: 2026-11-02]\n- [x] gym [repeat:: every week on Monday] [due:: 2026-10-26] [completion:: 2026-10-25]");   // fixed schedule: next copy stays
  assert.equal(taskLine.backdateDone("- [x] plain [scheduled:: 2026-10-25] [completion:: 2026-10-26]", "2026-10-25", "2026-10-26"), "- [x] plain [scheduled:: 2026-10-25] [completion:: 2026-10-25]");
});

test("backdating a weekday completion across the weekend agrees with the calendar", () => {
  const nextLine = "- [ ] t1 [repeat:: every weekday when done] [start:: 2026-11-30] [due:: 2026-12-01]";
  const doneLine = "- [x] t1 [repeat:: every weekday when done] [completion:: 2026-11-30]";
  const friday = "2026-11-27", monday = "2026-11-30";
  const calendar = new Task(nextLine).repeatRule.datesBetween(friday, monday);
  const [next, done] = taskLine.backdateDone(nextLine + "\n" + doneLine, friday, monday).split("\n");

  assert.deepEqual(calendar, [monday]);
  assert.equal(new Task(next).fields.due, calendar[0]);
  assert.equal(new Task(next).fields.start, "2026-11-29");
  assert.equal(new Task(done).doneOn, friday);
});

test("skipLines", () => {
  const ticked = "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [x] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [completion:: 2026-10-26]";
  const skipped = taskLine.skipLines(ticked);
  assert.equal(skipped, "- [ ] stretch [repeat:: every 3 days when done] [due:: 2026-10-29]\n- [-] stretch [repeat:: every 3 days when done] [due:: 2026-10-25] [cancelled:: 2026-10-26]");
  assert.equal(new Task(skipped.split("\n")[1]).key, new Task(ticked.split("\n")[0]).key);   // still the same task for history
});

test("skipLines of a missed copy: the next one on the first day from today its rule allows, today included", () => {
  const T = l => new Task(l);
  // Tasks moved "every day when done" to tomorrow and the weekday rule to the next Wednesday: from today instead
  assert.equal(taskLine.skipLines("- [ ] walk [repeat:: every day when done] [due:: 2026-11-08]\n- [x] walk [repeat:: every day when done] [due:: 2026-11-04] [completion:: 2026-11-07]", "2026-11-07"),
    "- [ ] walk [repeat:: every day when done] [due:: 2026-11-07]\n- [-] walk [repeat:: every day when done] [due:: 2026-11-04] [cancelled:: 2026-11-07]");
  assert.equal(taskLine.skipLines("- [ ] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-11]\n- [x] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-06] [completion:: 2026-11-09]", "2026-11-09"),
    "- [ ] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-09]\n- [-] gym [repeat:: every week on Monday, Wednesday when done] [due:: 2026-11-06] [cancelled:: 2026-11-09]");
  // the 1st of a month, a year: the rule's own next stays
  assert.equal(taskLine.skipLines("- [ ] rent [repeat:: every month on the 1st] [due:: 2026-12-01]\n- [x] rent [repeat:: every month on the 1st] [due:: 2026-11-01] [completion:: 2026-11-07]", "2026-11-07").split("\n")[0],
    "- [ ] rent [repeat:: every month on the 1st] [due:: 2026-12-01]");
  assert.equal(T("- [ ] x [repeat:: every 3 days when done] [due:: 2026-11-01]").firstDay("2026-11-07"), "2026-11-07");
  assert.equal(T("- [ ] x [repeat:: every 2 weeks on Saturday] [due:: 2026-11-01]").firstDay("2026-11-07"), "2026-11-07");
  assert.equal(T("- [ ] x [repeat:: every year] [due:: 2026-11-01]").firstDay("2026-11-07"), null);
});

test("pause state, skipping and overdue are the task's own", () => {
  const open = new Task("- [ ] walk [repeat:: every day] [due:: 2026-10-20]"), paused = new Task("- [ ] walk [repeat:: every week on Monday]");
  assert.equal(open.isPaused, false); assert.equal(paused.isPaused, true);
  assert.equal(taskLine.togglePause(open.line, "2026-10-28"), "- [ ] walk [repeat:: every day]");                          // pause: dates go
  assert.equal(taskLine.togglePause(paused.line, "2026-10-28"), "- [ ] walk [repeat:: every week on Monday] [due:: 2026-11-02]"); // resume: its next day
  assert.equal(open.canSkip, true);                                                              // a dated 🔁 one
  assert.equal(paused.canSkip, false);
  assert.equal(new Task("- [ ] call [due:: 2026-10-20]").canSkip, false);                              // not a repeat
  assert.equal(open.isOverdue("2026-10-28"), true);
  assert.equal(open.isOverdue("2026-10-20"), false);
  assert.equal(new Task("- [x] call [due:: 2026-10-20] [completion:: 2026-10-21]").isOverdue("2026-10-28"), false);
  assert.equal(paused.isOverdue("2026-10-28"), false);
});

test("taskChoices: one per task, by area, the most done first; the picks of its record", () => {
  const recs = {
    t1: { name: "Wash dishes", difficulty: "medium", area: "base", daytime: "evening", sticker: "cat.png" },
    t2: { name: "stretch", difficulty: "easy", area: "body" },
    t3: { name: "take out trash", difficulty: "medium", area: "base", pool: true },
  };
  const c = taskChoices([
    "- [x] t1 [completion:: 2026-10-01]", "- [x] t1 [completion:: 2026-10-20]",
    "- [ ] t2 [due:: 2026-11-01]", "- [x] t2 [completion:: 2026-09-01]",
  ].map(l => new Task(l, null, recs[l.match(/t\d+/)[0]])), new Map(Object.entries(recs)),
  ["body", "base"]);
  assert.deepEqual(c.map(x => [x.id, x.name, x.area, x.done, x.last]), [
    ["t2", "stretch", "body", 1, "2026-09-01"],
    ["t1", "Wash dishes", "base", 2, "2026-10-20"],
    ["t3", "take out trash", "base", 0, null],
  ]);
  assert.deepEqual(c[1].picks, { difficulty: "medium", area: "base", daytime: "evening", sticker: "cat.png" });
});

test("a line whose id has no record (hand-typed, or a stale tasks.json): its id is its name", () => {
  const t = T("- [ ] t99 [due:: 2026-11-09]");
  assert.equal(t.id, "t99");
  assert.equal(t.text, "t99");
  assert.equal(t.key, "t99");
  assert.equal(t.goal, null);
  assert.equal(t.sticker, null);
  assert.deepEqual([t.area, t.difficulty, t.daytime, t.after, t.rec], [null, null, null, null, null]);
  assert.equal(T("- [ ] t12x walk").id, null);   // not an id: its words lowercased are its key
  assert.equal(T("- [ ] t12x walk").key, "t12x walk");
});

test("sameAs: the same copy of a task (words, status, day), not its done copy or another day's", () => {
  const open = new Task("- [ ] workout [repeat:: every day] [due:: 2026-10-28]");
  assert.ok(open.sameAs(new Task("  - [ ] #⭐easy workout [repeat:: every day] [due:: 2026-10-28]")));
  assert.ok(!open.sameAs(new Task("- [x] workout [repeat:: every day] [due:: 2026-10-28] [completion:: 2026-10-28]")));
  assert.ok(!open.sameAs(new Task("- [ ] workout [repeat:: every day] [due:: 2026-10-29]")));
});

test("Task.of a pool item (a record with pool: true): its id as the line, its record", () => {
  const rec = { name: "take out trash", area: "base", pool: true };
  const t = Task.of({ id: "t3", pool: true, rec, path: "tasks.json" });
  assert.equal(t.line, "- t3");
  assert.equal(t.text, "take out trash");
  assert.equal(t.area, "base");
});

test("fieldsOf reads every field, a rule with words up to its ]", () => {
  assert.deepEqual(fieldsOf("- [ ] t1 [repeat:: every week on Monday, Friday] [due:: 2026-11-09]"),
    { repeat: "every week on Monday, Friday", due: "2026-11-09" });
});

test("taskLine.create: an open line with its text and the day it was made", () => {
  assert.equal(taskLine.create("t5", "2026-11-09"), "- [ ] t5 [created:: 2026-11-09]");
});

test("Task.nameKey: a name's words, lowercased, spaces folded (an id-like name stays a name)", () => {
  assert.equal(Task.nameKey("  Wash   Dishes "), "wash dishes");
  assert.equal(Task.nameKey("t12"), "t12");
  assert.notEqual(Task.nameKey("t12"), Task.nameKey("t12 run"));
});

test("a line as Tasks writes it (two spaces between fields): a date set, moved, dropped", () => {
  const l = "- [ ] t61  [repeat:: every day when done]  [due:: 2026-11-10]";
  assert.equal(taskLine.setDue(l, "2026-11-12"), "- [ ] t61  [repeat:: every day when done] [due:: 2026-11-12]");
  assert.equal(taskLine.place(l, null, false), "- [ ] t61  [repeat:: every day when done]");
  assert.equal(taskLine.backdateDone(l, "2026-11-09", "2026-11-10"), "- [ ] t61  [repeat:: every day when done]  [due:: 2026-11-09]");
});
