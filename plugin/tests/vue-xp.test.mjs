import { mountCard } from "./stubs/widget.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";

let LevelToday, LifeAreas;
before(async () => {
  LevelToday = (await import("#/widgets/xp/index.js")).LevelTodayCard;
  LifeAreas = (await import("#/widgets/xp/index.js")).LifeAreasCard;
});

test("LevelToday: level, XP, progress and a bar per vital with its reasons as the tooltip", () => {
  const hp = { name: "HP", mod: "hp", value: 12, max: 50, width: 24, title: "missed tasks −40, done today +2" };
  const data = { total: 2310, level: 11, progress: 185, cost: 350, fill: "52.9", vitals: [hp] };
  const el = mountCard(LevelToday, data).element;
  assert.equal(el.querySelector(".ui-level__text").textContent, "Level: 11 | Total XP: 2310");
  assert.equal(el.querySelector(".ui-level__progress-fill").style.width, "52.9%");
  const vital = el.querySelector(".ui-level__vital--hp");
  assert.equal(vital.getAttribute("aria-label"), "missed tasks −40, done today +2");   // the tooltip (v-tip)
  assert.equal(vital.querySelector(".ui-level__vital-value").textContent, "12/50");
});

test("LifeAreas: the chart's place, then the caption under it", () => {
  const w = mountCard(LifeAreas, { scores: {}, chart: null });
  assert.equal(w.element.lastElementChild.textContent, "last 4 weeks");
});
