import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT, readState, baseDate, shownDays, dateFor } from "#/pages/calendar/lib/tabState.js";

test("no or broken saved state gives the defaults", () => {
  assert.deepEqual(readState(undefined), DEFAULT);
  assert.deepEqual(readState({ view: "year", tab: "x", date: "soon", showDone: "yes", showRepeats: "no" }), DEFAULT);
  assert.deepEqual(DEFAULT, { date: null, view: "week", showDone: false, showSkipped: true, showRepeats: true, tab: "tasks", taskList: "all", taskStatus: "active", recurrence: "any", taskArea: null, backlogOpen: false });
});

test("a saved state comes back whole, with the repeats setting", () => {
  const s = { ...DEFAULT, date: "2026-10-05", view: "month", showDone: true, showSkipped: false, showRepeats: false, taskList: "pool", taskStatus: "archived", recurrence: "once", taskArea: "body", backlogOpen: true };
  assert.deepEqual(readState(s), s);
});

test("saved panel tabs reopen with their task list or recurrence filter", () => {
  for (const key of ["nodate", "ahead", "pool"])
    assert.deepEqual(readState({ tab: key }), { ...DEFAULT, taskList: key });
  assert.deepEqual(readState({ tab: "regulars" }), { ...DEFAULT, recurrence: "regular" });
});

test("no date follows today", () => {
  assert.equal(baseDate(DEFAULT, "2026-10-28"), "2026-10-28");
  assert.deepEqual(shownDays(DEFAULT, "2026-10-28"), ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"]);
  assert.equal(shownDays(DEFAULT, "2026-11-02")[0], "2026-11-02");   // the next Monday: the next week
  assert.equal(baseDate({ ...DEFAULT, date: "2026-10-05" }, "2026-10-28"), "2026-10-05");
});

test("the month view shows whole weeks around the month", () => {
  const days = shownDays({ ...DEFAULT, view: "month", date: "2026-10-15" }, "2026-10-28");
  assert.equal(days[0], "2026-09-28");
  assert.equal(days.length % 7, 0);
  assert.ok(days.includes("2026-10-31"));
});

test("a date in today's week (or month) means following today again", () => {
  const today = "2026-10-28";
  assert.equal(dateFor("2026-11-01", "week", today), null);          // Sunday of this week
  assert.equal(dateFor("2026-10-21", "week", today), "2026-10-21");  // last week stays picked
  assert.equal(dateFor("2026-10-03", "month", today), null);
  assert.equal(dateFor("2026-11-03", "month", today), "2026-11-03");
  assert.equal(dateFor(null, "week", today), null);
});

test("the Projects tab is a known tab", () => {
  assert.equal(readState({ tab: "projects" }).tab, "projects");
});

test("the Projects tab's state: a key and a known filter, else the defaults", async () => {
  const projects = await import("#/pages/projects/lib/tabState.js");
  assert.deepEqual(projects.readState(undefined), projects.DEFAULT);
  assert.deepEqual(projects.readState({ open: 5, filter: "x" }), projects.DEFAULT);
  assert.deepEqual(projects.readState({ open: "p2", filter: "paused" }), { open: "p2", filter: "paused" });
});
