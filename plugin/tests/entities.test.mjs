import { test } from "node:test";
import assert from "node:assert/strict";
import { Task } from "#/entities/task/index.js";
import { GoalWeek } from "#/widgets/goals/model/goalWeek.js";
import * as contract from "#/entities/goal/contract/goal.js";
import { Goal } from "#/entities/goal/index.js";
import { DailyNotificationSchedule } from "#/app/model/dailyNotificationSchedule.js";
import { CycleLog } from "#/entities/cycle/index.js";
import { vault } from "./stubs/vault.mjs";
import { JOURNALS_JSON, WEIGHT_JSON } from "#/shared/config/index.js";
import { logWeight, logBody, readJournals, WeightLog } from "#/entities/weight/index.js";
import { Market } from "#/entities/product/model/market.js";
import { catLabel } from "#/features/add-to-list/lib/market.js";
import { MarketItem } from "#/entities/product/index.js";
import { SavingsJar } from "#/widgets/savings/index.js";

// 2026-10-19 is a Monday
const w = new Goal({ name: "Stretching", days: [1, 3, 5], min: "10 minutes", plan: "if..." }, "stretch");
const l = new Goal({ name: "Reading", days: null, perWeek: 5 }, "read");

test("Goal: weekly targets and the required stable key", () => {
  assert.deepEqual([w.name, w.key, w.days, w.perWeek], ["Stretching", "stretch", [1, 3, 5], null]);
  assert.equal(l.weeklyTarget, 5); assert.equal(w.weeklyTarget, 3);
  assert.equal(new Goal({ days: [1], perWeek: 4 }, "x").perWeek, null);
  assert.equal(contract.goal({ name: "no key", remind: "18:00" }).valid, false);
});

test("GoalWeek counts distinct days in the selected week and every completed occurrence in history", () => {
  const dates = ["2026-10-19", "2026-10-19", "2026-10-20", "2026-10-12"];
  const goal = new GoalWeek(w, dates, "2026-10-22", "2026-10-22");
  assert.equal(goal.count, "2 of 3");
  assert.match(goal.min, /done 4× · last 20.10/);
  assert.deepEqual(goal.dots.map(dot => dot.status),
    ["done", "done", "missed", "none", "planned", "none", "none"]);
});

test("reminders", () => {
  const goals = [
    new Goal({ name: "Stretching", days: [1, 3, 5], plan: "after lunch → yoga mat" }, "stretch"),
    new Goal({ name: "Reading", perWeek: 5, min: "one chapter", remind: "20:30" }, "read"),
  ];
  assert.equal(goals[0].remind, "18:00");                 // default
  assert.equal(goals[1].remind, "20:30");
  const tasks = [
    { text: "stretch", goal: "stretch" },
    { text: "read", goal: "read" },
    { text: "meeting 10:00", goal: null },
    { text: "call 0:15 at night", goal: null },
    { text: "buy apples", goal: null },
  ];
  const dated = tasks.map(t => ({ ...t, isOpen: true, date: "2026-11-10" }));
  assert.deepEqual(new DailyNotificationSchedule(dated, "2026-11-10", goals).reminders, [
    { at: "00:00", title: "In 30 minutes", body: "call 0:15 at night" },
    { at: "09:30", title: "In 30 minutes", body: "meeting 10:00" },
    { at: "18:00", title: "Stretching", body: "after lunch → yoga mat" },
    { at: "20:30", title: "Reading", body: "one chapter" },
  ]);
});

function cycleLog(starts, ends = []) {
  return new CycleLog([
    ...starts.map(date => ({ kind: "start", date })), ...ends.map(date => ({ kind: "end", date })),
  ]);
}

test("CycleLog: the day of the cycle on a date", () => {
  assert.equal(cycleLog(["2026-10-05"]).on("2026-10-01"), null);
  // no end marked yet: still the period, however long (nothing is guessed)
  assert.deepEqual(cycleLog(["2026-10-05"]).on("2026-10-22"), { day: 18, length: 30, period: 8, nextStart: "2026-11-04", daysUntil: 13, isPeriod: true, ended: false });
  const c = cycleLog(["2026-08-01", "2026-08-29", "2026-09-28", "2026-10-27"]).on("2026-10-30");
  assert.equal(c.length, 29); assert.equal(c.day, 4); assert.equal(c.isPeriod, true);
});

test("one CycleLog uses the same snapshot for the forecast, recent rows and chart", () => {
  const boundaries = [
    { kind: "start", date: "2026-10-01" },
    { kind: "end", date: "2026-09-05" },
    { kind: "start", date: "2026-09-01" },
  ];
  const journal = new CycleLog(boundaries);
  boundaries.push({ kind: "start", date: "2026-10-15" });

  assert.equal(journal.on("2026-10-16").day, 16);
  assert.equal(journal.recent(2, "2026-10-16")[0].start, "2026-10-01");
  assert.deepEqual(journal.last(2), [{ start: "2026-09-01", length: 30, period: 5 }]);
  assert.equal(new CycleLog(boundaries).on("2026-10-16").day, 2);
});

test("CycleLog with end dates", () => {
  const s = ["2026-09-12", "2026-10-11"];
  const one = ends => cycleLog(["2026-10-11"], ends);
  // no end yet for the current cycle: the period goes on until one is marked
  assert.equal(one([]).on("2026-10-15").isPeriod, true);
  assert.equal(one([]).on("2026-10-30").isPeriod, true);
  assert.equal(one([]).on("2026-10-15").ended, false);
  // end recorded: period lasts exactly to it
  assert.equal(one(["2026-10-16"]).on("2026-10-16").isPeriod, true);
  assert.equal(one(["2026-10-16"]).on("2026-10-16").ended, true);
  assert.equal(one(["2026-10-16"]).on("2026-10-17").isPeriod, false);
  // past days of a week view see the end even if it is after them
  assert.equal(one(["2026-10-16"]).on("2026-10-13").ended, false);
  assert.equal(one(["2026-10-16"]).on("2026-10-13").isPeriod, true);
  // previous cycle's end does not end the current one
  const c = cycleLog(s, ["2026-09-17"]).on("2026-10-12");
  assert.deepEqual([c.isPeriod, c.ended], [true, false]);
  // the usual length isn't used to end the current one: day 7 is still the period
  assert.equal(cycleLog(s, ["2026-09-17"]).on("2026-10-17").isPeriod, true);
  // a past cycle with no end marked: its days aren't counted as the period (unknown, not guessed)
  assert.equal(cycleLog(s, []).on("2026-09-13").isPeriod, false);
});

test("WeightLog: entries by date, the last one, a day set", async () => {
  const log = new WeightLog([{ date: "2026-10-21", kg: 70.1 }, { date: "2026-10-08", kg: 70.8 }, { date: "2026-10-23", kg: 70.5 }]);
  assert.deepEqual(log.entries, [{ date: "2026-10-08", kg: 70.8 }, { date: "2026-10-21", kg: 70.1 }, { date: "2026-10-23", kg: 70.5 }]);
  assert.deepEqual(log.last, { date: "2026-10-23", kg: 70.5 });
  assert.equal(log.weekChange, -0.3);   // Oct 8 is the last measurement on or before Oct 16
  const cutoff = { date: "2026-10-16", kg: 69.7 };
  assert.equal(new WeightLog([...log.entries, cutoff]).weekChange, 0.8);
  assert.equal(new WeightLog(log.entries.slice(-2)).weekChange, null);
  assert.equal(new WeightLog([]).last, null);
  assert.equal(new WeightLog([]).weekChange, null);
  // A new date gets an ID; recording the same date preserves its ID and other entries.
  globalThis.window = { moment: () => ({ format: () => "2026-10-23" }) };
  const old = { date: "2026-10-21", kg: 70.1 };
  const { files } = vault({ [WEIGHT_JSON]: JSON.stringify({ w8: old }) });
  await logWeight("70,5");
  assert.deepEqual(JSON.parse(files[WEIGHT_JSON]), { w8: old, w9: { date: "2026-10-23", kg: 70.5 } });
  await logWeight(71);
  assert.deepEqual(JSON.parse(files[WEIGHT_JSON]), { w8: old, w9: { date: "2026-10-23", kg: 71 } });
  delete files[WEIGHT_JSON];
  await logWeight(70.5);
  assert.deepEqual(JSON.parse(files[WEIGHT_JSON]), { w1: { date: "2026-10-23", kg: 70.5 } });
});

test("MarketItem: its name and category from its record; without one, its id", () => {
  const rec = { name: "green tea", type: "food" };
  const i = new MarketItem({ item: "m1", done: "2026-11-09" }, "l3", rec);
  assert.deepEqual([i.id, i.item, i.name, i.type, i.isDone, i.doneOn], ["l3", "m1", "green tea", "food", true, "2026-11-09"]);
  const missing = new MarketItem({ item: "m3", done: null }, "l4");
  assert.equal(missing.name, "m3"); assert.equal(missing.type, "other");
  assert.equal(new MarketItem(i.record, "l3", { type: "gone" }).category, "other");
  assert.equal(new MarketItem(i.record, "l3", { type: "pet" }).category, "pet");
  assert.equal(catLabel("other"), "✦ Other"); assert.equal(catLabel("gone"), "gone");
});

test("Market: purchase history and open items from list records", () => {
  const items = [
    new MarketItem({ item: "m1", done: "2026-10-02" }, "l1", { name: "tea", type: "food" }),
    new MarketItem({ item: "m2", done: null }, "l2", { name: "soap", type: "care" }),
    new MarketItem({ item: "m3", done: "2026-10-01" }, "l3", { name: "rice", type: "food" }),
  ];
  const market = new Market(Object.fromEntries(items.map(i => [i.id, i.record])),
    Object.fromEntries(items.map(i => [i.item, i.product])));
  assert.deepEqual(market.purchases, [
    { id: "m1", name: "tea", type: "food", date: "2026-10-02" },
    { id: "m3", name: "rice", type: "food", date: "2026-10-01" },
  ]);
  assert.deepEqual([...market.open], ["m2"]);
});

test("paydays: the 16th and the 30th (a short month's last day), a weekend one on the Friday before", () => {
  assert.deepEqual(SavingsJar.paydays("2026-10-01", "2026-11-30"), ["2026-10-16", "2026-10-30", "2026-11-16", "2026-11-30"]);
  assert.deepEqual(SavingsJar.paydays("2027-01-01", "2027-02-28"), ["2027-01-15", "2027-01-29", "2027-02-16", "2027-02-26"]);
  assert.deepEqual(SavingsJar.paydays("2026-10-17", "2026-10-29"), []);
});

test("SavingsJar: saved, deposits, the payday's deposit until it's in, the halfway words", () => {
  const note = "---\nper_payday: 12000\n---\n- 2026-10-16 12000\n- 2026-10-31 20 000\nnot a deposit\n";
  const jar = new SavingsJar(note, undefined, { per_payday: 12000 });
  assert.equal(jar.saved, 32000);
  assert.equal(jar.deposits.length, 2);
  assert.equal(jar.pct, null);                                          // no price: no percent
  assert.equal(jar.due("2026-10-31"), null);                            // the 30th's deposit is in (on the 31st)
  assert.deepEqual(jar.due("2026-11-17"), { payday: "2026-11-16", sum: 12000 });
  assert.deepEqual(jar.next("2026-11-17", 2), ["2026-11-30", "2026-12-16"]);
  assert.equal(new SavingsJar("- 2026-10-16 2.5\n- 2026-10-31 1,5\n").saved, 4);   // a fraction counts
  assert.equal(new SavingsJar("- 2026-10-16 1\u00a0000\n").saved, 1000);             // a non-breaking space, as Intl writes it

  const priced = new SavingsJar(note, undefined, { per_payday: 12000, price: 60000 });
  assert.equal(priced.pct, 53);
  assert.equal(priced.left, 28000);
  assert.equal(new SavingsJar("- 2026-10-16 10000", undefined, { price: 60000 }).pct, 17);
});

test("CycleLog.last: the latest finished cycles, their length and period length", () => {
  const log = cycleLog(["2026-07-01", "2026-07-29", "2026-08-27", "2026-09-27", "2026-10-27"], ["2026-07-06", "2026-08-03", "2026-09-04"]);
  assert.deepEqual(log.last(3), [
    { start: "2026-07-29", length: 29, period: 6 },
    { start: "2026-08-27", length: 31, period: 9 },
    { start: "2026-09-27", length: 30, period: null },   // no end recorded
  ]);
  assert.deepEqual(cycleLog(["2026-10-27"]).last(4), []);   // the current one isn't finished
});

test("body journal saves an entry by date without changing other dates or journals", async () => {
  const filesOnDisk = {
    j1: { name: "Skin", reasons: ["rain, sleep"], lag: 1, entries: {
      "2026-10-30": { level: 2, reasons: ["rain, sleep"] },
      "2026-10-31": { level: 0, reasons: [] },
    } },
    j2: { name: "Energy", reasons: [], lag: 0, entries: {} },
  };
  const { files } = vault({ [JOURNALS_JSON]: JSON.stringify(filesOnDisk) });
  assert.equal(await logBody("j1", 1, ["rain, sleep"], "2026-10-31"), true);
  assert.equal(await logBody("j2", 3, [], "2026-11-01"), true);
  assert.deepEqual(JSON.parse(files[JOURNALS_JSON]), {
    j1: { ...filesOnDisk.j1, entries: {
      "2026-10-30": { level: 2, reasons: ["rain, sleep"] },
      "2026-10-31": { level: 1, reasons: ["rain, sleep"] },
    } },
    j2: { ...filesOnDisk.j2, entries: { "2026-11-01": { level: 3, reasons: [] } } },
  });
  const [energy, skin] = await readJournals();
  assert.equal(energy.id, "j2");
  assert.deepEqual(skin.entries.get("2026-10-31"), {
    date: "2026-10-31", level: 1, reasons: ["rain, sleep"],
  });
});

test("CycleLog.recent: the current cycle so far, then the finished ones, newest first; ovulation 14 days before the end", () => {
  const log = cycleLog(["2026-08-27", "2026-09-27", "2026-10-27"], ["2026-09-05", "2026-10-03"]);
  assert.deepEqual(log.recent(3, "2026-10-31"), [
    { start: "2026-10-27", end: "2026-10-31", days: 5, period: null, ovulation: null, current: true },
    { start: "2026-09-27", end: "2026-10-26", days: 30, period: 7, ovulation: 16, current: false },
    { start: "2026-08-27", end: "2026-09-26", days: 31, period: 10, ovulation: 17, current: false },
  ]);
});

test("the morning summary: today's open tasks and the overdue ones as the calendar's Missed? counts them", async () => {
  const t = (status, due, goal = null) => new Task(`- [${status}] t1 [due:: ${due}]`, null, { goal });
  const tasks = [t(" ", "2026-11-10"), t(" ", "2026-11-08"), t(" ", "2026-11-07", "workout"),
    t("-", "2026-11-06"), t("x", "2026-11-05"), t(" ", "2026-11-12")];
  assert.deepEqual(new DailyNotificationSchedule(tasks, "2026-11-10", []).dayCounts, { due: 1, overdue: 2 });   // a skipped copy isn't overdue
});

test("MarketItem shows recipe needs in the order they were added", () => {
  const needs = [{ dish: "Stew", amount: "900 g" }, { dish: "Soup", amount: "" }];
  const item = new MarketItem({ item: "m1", done: "2026-11-24", needs }, "l7");
  assert.deepEqual(item.needs, needs);
  assert.equal(item.doneOn, "2026-11-24");
});
