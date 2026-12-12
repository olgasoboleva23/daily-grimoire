import { test } from "node:test";
import assert from "node:assert/strict";
import { readState, saved, withParams, isStep } from "#/app/lib/router.js";
import { pages } from "#/shared/config/index.js";

test("readState: unknown pages and invalid fields become a whole state", () => {
  assert.equal(readState({ page: "nope", calendar: { view: "x" } }).page, "dashboard");
  assert.equal(readState(null).calendar.view, "week");
  assert.equal(readState({ dashboard: { date: 5 } }).dashboard.date, null);
  for (const page of Object.keys(pages)) assert.equal(readState({ page }).page, page);
  assert.equal(readState({ page: "constructor" }).page, "dashboard");
  assert.equal(readState({ page: "projects", projects: { open: 1 } }).page, "projects");
  assert.equal(readState({ projects: { open: 1 } }).projects.open, 1);
});

test("saved: the calendar's area and picked day stay out", () => {
  const s = readState({ page: "calendar" });

  s.calendar.area = "body";
  s.calendar.picked = "2026-11-06";

  assert.equal("area" in saved(s).calendar, false);   // a contract: these are never saved
  assert.equal("picked" in saved(s).calendar, false);
  assert.equal(saved(s).page, "calendar");
});

test("withParams: a copy; changing it leaves the source alone", () => {
  const a = readState({ page: "calendar" });
  const b = withParams(a, "calendar", { view: "month" });

  assert.equal(b.calendar.view, "month");
  assert.equal(a.calendar.view, "week");
});

test("isStep: a page or an open project is a step; a calendar week is not", () => {
  const a = readState({ page: "calendar" });

  assert.equal(isStep(a, withParams(a, "dashboard")), true);
  assert.equal(isStep(a, withParams(a, "calendar", { date: "2026-12-01" })), false);
  assert.equal(isStep(a, withParams(a, "calendar", {})), false);
  assert.equal(isStep(a, withParams(a, "calendar")), false);
  assert.equal(isStep(a, withParams(a, "projects", { open: 1 })), true);
});

test("readState: the Recipes page's tab is a tag (⚙ Settings has the list), else all", () => {
  assert.equal(readState({ food: { course: "breakfast" } }).food.course, "breakfast");
  assert.equal(readState({ food: { course: 5 } }).food.course, "all");
  assert.equal(readState(null).food.course, "all");
});

test("Food keeps the selected tab and dish filter when saving and restoring the layout", () => {
  const recipes = readState({ page: "food", food: { tab: "recipes", course: "breakfast" } });

  assert.equal(recipes.page, "food");
  assert.deepEqual(recipes.food, { tab: "recipes", course: "breakfast" });
  const food = withParams(recipes, "food", { tab: "diary" });
  assert.deepEqual(food.food, { tab: "diary", course: "breakfast" });
  assert.deepEqual(readState({ page: "food" }).food, { tab: "diary", course: "all" });
  assert.deepEqual(readState(saved(recipes)), recipes);
  assert.deepEqual(withParams(food, "food", { tab: "recipes" }), recipes);
});
