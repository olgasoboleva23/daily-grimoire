import { test } from "node:test";
import assert from "node:assert/strict";
import { FoodJournal } from "#/pages/food/model/foodJournal.js";
import { Dish } from "#/entities/dish/index.js";
import {
  readLog, DEFAULT_MARKS, FoodDay, FoodSettings, logEaten, removeEaten, saveMarks, setFoodNote, setTrainingTask,
} from "#/entities/food-log/index.js";
import { Course } from "#/entities/course/index.js";
import { forFood } from "#/pages/food/lib/food.js";

import { FOOD_DATA } from "#/shared/config/index.js";
import { testDatabase, seedFood, seedMarket } from "./stubs/database.mjs";
import { vault } from "./stubs/vault.mjs";

const MARKS = [{ tag: "m1", icon: "🍫", name: "какао" }];
const FOOD = {
  marks: MARKS, task: "t5",

};
const LOG = {
  "2026-11-02": { eaten: ["m1", "m2"], note: "сыпь на подбородке" },
  "2026-11-03": { eaten: ["m1"], note: "" },
};

const items = [{ id: "m1", type: "food", name: "каша с 4 ч", marks: ["m1"] },
  { id: "m2", type: "food", name: "кофе с бзм", marks: ["m3"] }];

async function seedJournal() {
  await seedMarket({ products: Object.fromEntries(items.map(({ id, ...item }) => [id, item])) });
  await seedFood(LOG);
}

test("food settings keep the training task and use the default marks until edited", async () => {
  const { files } = vault({ [FOOD_DATA]: JSON.stringify(FOOD) });
  assert.deepEqual(new FoodSettings(FOOD).marks, MARKS);
  assert.deepEqual(DEFAULT_MARKS.map(m => m.icon), ["🍫", "🥛", "🥛↓"]);
  assert.equal(new FoodSettings({}).marks, DEFAULT_MARKS);
  await saveMarks([]);
  assert.deepEqual(JSON.parse(files[FOOD_DATA]), { ...FOOD, marks: [] });
  await setTrainingTask("t9");
  assert.deepEqual(JSON.parse(files[FOOD_DATA]), { marks: [], task: "t9" });
});

test("journal edits preserve other dates and drop a day after its last meal and note", async t => {
  const first = "2026-11-02", second = "2026-11-03", third = "2026-11-04";
  const { image } = await testDatabase(t);
  await seedJournal();
  const read = () => readLog(first, third);
  assert.deepEqual(new FoodDay(LOG[first], first).eaten, ["m1", "m2"]);
  assert.equal(new FoodDay(LOG[first], first).note, LOG[first].note);
  assert.deepEqual(new FoodDay(undefined, third).eaten, []);
  assert.equal(new FoodDay(LOG[second], second).note, "");
  await logEaten(second, "m2");
  assert.deepEqual((await read())[second], { eaten: ["m1", "m2"], note: "" });
  await logEaten(third, "m2");
  assert.deepEqual((await read())[third], { eaten: ["m2"], note: "" });
  await removeEaten(first, 1);
  assert.deepEqual((await read())[first], { eaten: ["m1"], note: LOG[first].note });
  const before = image();
  await removeEaten(first, 5);
  assert.equal(image(), before);
  await setFoodNote(first, " прошло ");
  assert.equal((await read())[first].note, "прошло");
  await setFoodNote(second, "ок");
  assert.deepEqual((await read())[second], { eaten: ["m1","m2"], note: "ок" });
  await setFoodNote(first, "");
  assert.deepEqual((await read())[first], { eaten: ["m1"], note: "" });
  await removeEaten(third, 0);
  assert.deepEqual(Object.keys(await read()), [first, second]);
  await setFoodNote(third, "ок");
  await setFoodNote(third, "");
  assert.deepEqual(Object.keys(await read()), [first, second]);
});

for (const [name, call] of [
  ["meal date", () => logEaten("not a date", "m1")],
  ["removal index", () => removeEaten("2026-11-02", -1)],
  ["note text", () => setFoodNote("2026-11-02", 0)],
  ["mark name", () => saveMarks([{ icon: "A", name: " " }])],
  ["training task", () => setTrainingTask("")],
]) test("invalid " + name + " leaves the journal and its settings intact", async t => {
  const { image, files } = await testDatabase(t, vault({ [FOOD_DATA]: JSON.stringify(FOOD) }));
  await seedJournal();
  const before = image();
  assert.equal(await call(), false);
  assert.equal(image(), before);
  assert.deepEqual(JSON.parse(files[FOOD_DATA]), FOOD);
});

test("foodWeek: a row per day: what was eaten with its marks, the marks counted, each "
  + "journal's level after its lag, the courses on, the note", () => {
  const marks = [...DEFAULT_MARKS];
  const entries = new Map([["2026-11-03", { level: 2, reasons: ["🍰"] }]]);
  const journals = [{ path: "J/Skin.md", name: "Skin", lag: 1, entries }];
  // a course as courses.json keeps it; АЕ has no ranges: 1-90, as the course's grid shows it
  const courses = [forFood(new Course({ start: "2026-11-02", meds: [
    { name: "мастодинон", code: "МА", times: ["morning", "evening"], ranges: [{ from: 1, to: 10 }] },
    { name: "баксет", code: "БА", times: [], ranges: [{ from: 1, to: 1 }] }, { name: "аевит", code: "АЕ" },
  ], marks: { "2026-11-02": { "МА☀️": "✅", "БА": "❌" } } }, "c1"))];
  const days = ["2026-11-02", "2026-11-03"];
  const [mon, tue] =
    new FoodJournal({ items, dishes: [], marks, log: LOG, journals, courses }).week(days);

  assert.deepEqual(mon.items.map(i => [i.id, i.name, i.icons]),
    [["m1", "каша с 4 ч", "🍫"], ["m2", "кофе с бзм", "🥛↓"]]);
  assert.deepEqual(mon.counts, { m1: 1, m2: 0, m3: 1 });
  // the next day's
  assert.deepEqual(mon.journals, [{ name: "Skin", level: 2, reasons: ["🍰"], on: "2026-11-03" }]);
  // the course's medicines on that day: a short code each, the full name for its tip
  assert.deepEqual(mon.courses, [{ id: "c1", name: "мастодинон, баксет, аевит", meds: [
    { code: "МА", name: "мастодинон", taken: true },
    { code: "БА", name: "баксет", taken: false },
    { code: "АЕ", name: "аевит", taken: false },
  ] }]);
  // баксет's one day is over
  assert.deepEqual(tue.courses[0].meds.map(m => m.code), ["МА", "АЕ"]);
  assert.equal(mon.note, "сыпь на подбородке");
  assert.deepEqual(tue.journals, [{ name: "Skin", level: null, reasons: [], on: "2026-11-04" }]);
});

test("foodWeek: a task set puts its done days on the rows; no task, no field", () => {
  const days = ["2026-11-02", "2026-11-03"];
  const args = { items: [], dishes: [], marks: [], log: {}, journals: [], courses: [], days };
  const task = { id: "t5", name: "gym", days: new Set(["2026-11-02"]) };
  const [mon, tue] = new FoodJournal({ ...args, task }).week(days);

  assert.deepEqual([mon.trained, tue.trained], [true, false]);
  assert.equal(new FoodJournal(args).week(days)[0].trained, undefined);
});

test("foodWeek: a medicine with ranges is off the course's gap days (days 3-4 here)", () => {
  const courses = [forFood(new Course({ start: "2026-11-02", marks: {}, meds: [
    { name: "мастодинон", code: "МА", times: [], ranges: [{ from: 1, to: 2 }, { from: 5, to: 6 }] },
    { name: "аевит", code: "АЕ", times: [], ranges: [{ from: 1, to: 6 }] },
  ] }, "c1"))];
  const days = ["2026-11-01", "2026-11-02", "2026-11-04", "2026-11-06", "2026-11-07", "2026-11-08"];
  const rows = new FoodJournal({ items: [], dishes: [], marks: [...DEFAULT_MARKS], log: {}, journals: [], courses }).week(days);

  assert.deepEqual(rows.map(r => r.courses.flatMap(c => c.meds.map(m => m.code))),
    [[], ["МА", "АЕ"], ["АЕ"], ["МА", "АЕ"], ["МА", "АЕ"], []]);
});

test("food choices show the replacement set; day counts use only the main ingredient", () => {
  const date = "2026-11-20";
  const data = { items, dishes: [{ id: "d1", record: { name: "Meal", ingredients: [
    { item: "m1", amount: { value: 100, unit: "g" }, alt: [
      { item: "m2", amount: { value: 50, unit: "g" } }, { item: "m9", amount: null },
    ] },
  ] } }], marks: DEFAULT_MARKS, log: { [date]: { eaten: ["d1"] } } };
  const choice = new FoodJournal({ ...data, today: date }).choices(new Map()).find(c => c.id === "d1");
  assert.deepEqual(choice.ingredients, [`${items[0].name} / ${items[1].name} + m9`]);
  const [day] = new FoodJournal({ ...data, journals: [], courses: [] }).week([date]);
  assert.deepEqual(day.counts, { m1: 1, m2: 0, m3: 0 });
  const [gone] = Dish.list(data);
  assert.equal(gone.missing, true);
  assert.deepEqual(gone.ingredients[0],
    { item: "m1", name: items[0].name, amount: { value: 100, unit: "g" }, alt: [
      { item: "m2", name: items[1].name, amount: { value: 50, unit: "g" } }, { item: "m9", name: "m9", amount: null },
    ] });
});
