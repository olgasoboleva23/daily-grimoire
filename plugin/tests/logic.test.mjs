import { test } from "node:test";
import assert from "node:assert/strict";
import { monthGrid, weekOf } from "#/shared/lib/dates.js";
import { MarketHistory } from "#/entities/product/model/marketHistory.js";
import { marketChoices } from "#/features/add-to-list/lib/market.js";
import { findChoices } from "#/shared/lib/find.js";
import { Task } from "#/entities/task/index.js";
import { RepeatRule } from "#/entities/task/model/repeatRule.js";
import { ruleText } from "#/pages/calendar/lib/calendar.js";
import { levelInfo, vitals, xpLegend } from "#/widgets/xp/lib/xp.js";
import { CycleLog } from "#/entities/cycle/index.js";

// 2026-10-19 is a Monday
test("weeks", () => {
  assert.deepEqual(weekOf("2026-10-22"), ["2026-10-19","2026-10-20","2026-10-21","2026-10-22","2026-10-23","2026-10-24","2026-10-25"]);
  assert.deepEqual(weekOf("2026-10-25")[0], "2026-10-19");
});

test("marketChoices: every item bought before, by category, most bought first", () => {
  const h = [
    { name: "rice", type: "home", date: "2026-06-01" },
    { name: "Apples", type: "food", date: "2026-09-01" },
    { name: "kiwi", type: "food", date: "2026-06-12" },
    { name: "apples", type: "food", date: "2026-09-11" },
    { name: "Rice", type: "food", date: "2026-09-03" },
  ];
  const c = marketChoices(new MarketHistory(h), new Set(["kiwi"]));
  assert.deepEqual(c.map(x => [x.name, x.type, x.buys, x.last, x.onList]), [
    ["apples", "food", 2, "2026-09-11", false],
    ["Rice", "food", 2, "2026-09-03", false],     // the last spelling and category win
    ["kiwi", "food", 1, "2026-06-12", true],
  ]);
});

test("findChoices: words in any order, a new item when nothing has that name", () => {
  const c = marketChoices(new MarketHistory([{ name: "green tea", type: "food", date: "2026-09-01" }, { name: "tea cups", type: "home", date: "2026-09-02" }]), new Set());
  assert.deepEqual(findChoices(c, "").map(x => x.name), ["green tea", "tea cups"]);
  assert.deepEqual(findChoices(c, "Tea gr").map(x => x.name), ["green tea", "Tea gr"]);
  assert.equal(findChoices(c, "Tea gr").at(-1).isNew, true);
  assert.deepEqual(findChoices(c, " green TEA ").map(x => x.name), ["green tea"]);
});

test("supplyStats", () => {
  const h = [
    { name: "Apples", type: "food", date: "2026-09-01" },
    { name: "apples ", type: "food", date: "2026-09-11" },
    { name: "apples", type: "food", date: "2026-09-21" },
    { name: "Rice", type: "food", date: "2026-06-01" },
    { name: "rice", type: "home", date: "2026-09-03" },
    { name: "kiwi", type: "food", date: "2026-06-12" },
  ];
  const s = new MarketHistory(h).supplyStats("2026-09-30");
  assert.deepEqual(s.map(x => x.name), ["apples", "rice"]);          // bought once: not a staple
  const apples = s[0];
  assert.deepEqual([apples.buys, apples.avg, apples.since, apples.due, apples.type], [3, 10, 9, true, "food"]);
  const salt = s[1];
  assert.deepEqual([salt.buys, salt.avg, salt.type], [2, null, "home"]); // <3 buys: no forecast; last type wins
  assert.equal(salt.due, false);
  assert.equal(new MarketHistory(h).supplyStats("2026-09-25")[0].due, false);        // 4 of 10 days
});

test("levelInfo", () => {
  assert.deepEqual(levelInfo(0, 100, 25),   { level: 1, progress: 0,  cost: 100 });
  assert.deepEqual(levelInfo(99, 100, 25),  { level: 1, progress: 99, cost: 100 });
  assert.deepEqual(levelInfo(100, 100, 25), { level: 2, progress: 0,  cost: 125 });
  assert.deepEqual(levelInfo(260, 100, 25), { level: 3, progress: 35, cost: 150 });
});

test("xpLegend: each level's top XP, the last one above the one before it (the Settings' numbers)", () => {
  const levels = [{ name: "", max: 0, cls: "v0" }, { name: "SPARK", max: 20, cls: "v1" },
    { name: "AURA", max: 60, cls: "v3" }, { name: "TRANSFORMATION", max: Infinity, cls: "v4" }];
  assert.deepEqual(xpLegend(levels).map(l => l.max), [0, 20, 60, "60+"]);
});

test("RepeatRule dates after the start and through the last day", () => {
  const p = (rule, from, until) => new RepeatRule(rule).datesBetween(from, until);
  assert.deepEqual(p("every day when done", "2026-10-26", "2026-10-29"), ["2026-10-27", "2026-10-28", "2026-10-29"]);
  assert.deepEqual(p("every 3 days when done", "2026-10-26", "2026-11-04"), ["2026-10-29", "2026-11-01", "2026-11-04"]);
  // 2026-10-27 is a Tuesday
  assert.deepEqual(p("every week on Tuesday, Thursday", "2026-10-27", "2026-11-05"), ["2026-10-29", "2026-11-03", "2026-11-05"]);
  assert.deepEqual(p("every week", "2026-10-27", "2026-11-10"), ["2026-11-03", "2026-11-10"]);
  assert.deepEqual(p("every month on the 1st", "2026-11-01", "2027-01-15"), ["2026-12-01", "2027-01-01"]);
  assert.deepEqual(p("every 2 months when done", "2026-08-31", "2027-01-01"), ["2026-10-31", "2026-12-31"]);
  assert.deepEqual(p("every month", "2026-01-31", "2026-03-31"), ["2026-02-28", "2026-03-31"]);   // clamps, keeps the 31st
  assert.deepEqual(p("every year", "2026-02-14", "2028-12-31"), ["2027-02-14", "2028-02-14"]);
  assert.deepEqual(p("every fortnight-ish", "2026-10-26", "2026-12-31"), []);   // unknown rule: nothing
});

test("monthGrid", () => {
  const g = monthGrid("2026-10-15");   // Oct 2026 starts on Thursday
  assert.equal(g[0], "2026-09-28"); assert.equal(g.length % 7, 0); assert.equal(g.at(-1), "2026-11-01");
});

test("ruleText", () => {
  assert.equal(ruleText("every 3 days when done"), "every 3 days after done");
  assert.equal(ruleText("every day when done "), "daily after done");
  assert.equal(ruleText("every 2 months when done"), "every 2 months after done");
  assert.equal(ruleText("every week on Monday, Wednesday, Friday when done"), "Mon · Wed · Fri after done");
  assert.equal(ruleText("every week on Tuesday, Thursday"), "Tue · Thu");
  assert.equal(ruleText("every month on the 1st"), "monthly, the 1st");
  assert.equal(ruleText("every year"), "yearly");
  assert.equal(ruleText("every weekday"), "every weekday");   // unknown: as written
});


test("vitals: HP loses 2 a star for each missed task, gets 1 a star back for each done today", () => {
  const T = (l, difficulty) => new Task(l, null, { difficulty });
  const v = vitals({
    missed: [T("- [ ] t1 [due:: 2026-10-24]", "hard"), T("- [ ] t2 [due:: 2026-10-22]", "easy")],
    doneToday: [T("- [x] t3 [completion:: 2026-10-31]", "medium")],
  });
  assert.deepEqual(v, { hp: 44, hpMax: 50, damage: 8, heal: 2 });
  assert.equal(vitals({ missed: Array(20).fill(T("- [ ] t4 [due:: 2026-10-01]", "hard")), doneToday: [] }).hp, 0);
});

test("MP by the day of the cycle: period 1, after it 3, the fertile days and ovulation 4, then 3, the last 5 days 2", () => {
  // a 30-day cycle, 6-day period: ovulation on day 16
  assert.deepEqual(CycleLog.mpPhases(30, 6), [
    { from: 1, to: 6, value: 1, phase: "period" }, { from: 7, to: 10, value: 3, phase: "follicular" },
    { from: 11, to: 17, value: 4, phase: "ovulation" }, { from: 18, to: 25, value: 3, phase: "luteal" },
    { from: 26, to: 30, value: 2, phase: "pre-period" },
  ]);
  const on = (day, isPeriod = day <= 6) => CycleLog.mana({ day, length: 30, period: 6, isPeriod });
  assert.deepEqual({ ...on(2) }, { value: 1, max: 4, phase: "period", day: 2, up: { value: 3, in: 5 }, phases: CycleLog.mpPhases(30, 6) });
  assert.equal(on(5, false).phase, "follicular");                          // the period ended early
  assert.equal(on(8, true).value, 1);                                      // or goes on longer
  assert.deepEqual(on(7).up, { value: 4, in: 4 });
  assert.equal(on(12).up, null);                                           // the top: nothing higher until the next cycle
  assert.equal(on(33).phase, "pre-period");                                // late: still before the period
  assert.equal(CycleLog.mana(null), null);                                          // no Cycle.md: no bar
  assert.equal(on(7).line, "MP 3/4 · follicular · ↑4 in 4 d");
  assert.equal(on(12).line, "MP 4/4 · ovulation");
  assert.equal(on(7).table, "day 1–6 · period · MP 1\nday 7–10 · follicular · MP 3\nday 11–17 · ovulation · MP 4\nday 18–25 · luteal · MP 3\nday 26–30 · pre-period · MP 2");
});

test("weekday repeats skip Saturday and Sunday", () => {
  assert.deepEqual(new RepeatRule("every weekday").datesBetween("2026-11-26", "2026-12-01"),
    ["2026-11-27", "2026-11-30", "2026-12-01"]);
});
