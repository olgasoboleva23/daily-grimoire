import { seedTasks } from "./stubs/task-data.mjs";
import { readLog, productMeal, dishMeal, seedFoodSettings, readFoodSettings } from "./stubs/health.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { FoodJournal } from "#/pages/food/model/foodJournal.js";
import { Dish } from "#/entities/dish/index.js";
import {
  DEFAULT_MARKS, FoodDay, FoodSettings, logEaten, removeEaten, saveMarks, setFoodNote, setTrainingTask,
} from "#/entities/food-log/index.js";
import { asCourse } from "./stubs/courses.mjs";
import { forFood } from "#/pages/food/lib/food.js";

import { testDatabase, seedFood, seedMarket } from "./stubs/database.mjs";

const MARKS = [{ id: 1, icon: "🍫", name: "какао" }];
const FOOD = {
  marks: MARKS, task: 5,
};
const LOG = {
  "2026-11-02": { eaten: [productMeal(1), productMeal(2)], note: "сыпь на подбородке" },
  "2026-11-03": { eaten: [productMeal(1)], note: "" },
};

const items = [{ id: 1, type: "food", name: "каша с 4 ч", marks: [1] },
  { id: 2, type: "food", name: "кофе с бзм", marks: [3] }];

async function seedJournal() {
  await seedMarket({ products: Object.fromEntries(items.map(({ id, ...item }) => [id, item])) });
  await seedFood(LOG);
}

test("food settings keep the training task and use the default marks until edited", async t => {
  await testDatabase(t);
  await seedTasks({ 5: { name: "Walk" }, 9: { name: "Swim" } });
  await seedFoodSettings(FOOD);
  assert.deepEqual(new FoodSettings(FOOD).marks, MARKS);
  assert.deepEqual(DEFAULT_MARKS.map(m => m.icon), ["🍫", "🥛", "🥛↓"]);
  assert.equal(new FoodSettings({}).marks, DEFAULT_MARKS);
  await saveMarks([]);
  assert.deepEqual(await readFoodSettings(), { ...FOOD, marks: [] });
  await setTrainingTask(9);
  assert.deepEqual(await readFoodSettings(), { marks: [], task: 9 });
});

test("journal edits preserve other dates and drop a day after its last meal and note", async t => {
  const first = "2026-11-02", second = "2026-11-03", third = "2026-11-04";
  const { image } = await testDatabase(t);
  await seedJournal();
  const read = () => readLog(first, third);
  assert.deepEqual(new FoodDay(LOG[first], first).eaten, [productMeal(1), productMeal(2)]);
  assert.equal(new FoodDay(LOG[first], first).note, LOG[first].note);
  assert.deepEqual(new FoodDay(undefined, third).eaten, []);
  assert.equal(new FoodDay(LOG[second], second).note, "");
  await logEaten(second, productMeal(2));
  assert.deepEqual((await read())[second], { id: 2, eaten: [productMeal(1, 3), productMeal(2, 4)], note: "" });
  await logEaten(third, productMeal(2));
  assert.deepEqual((await read())[third], { id: 3, eaten: [productMeal(2, 5)], note: "" });
  await removeEaten(first, 2);
  assert.deepEqual((await read())[first], { id: 1, eaten: [productMeal(1, 1)], note: LOG[first].note, noteId: 1 });
  const before = image();
  await removeEaten(first, 5);
  assert.equal(image(), before);
  await setFoodNote(first, " прошло ");
  assert.equal((await read())[first].note, "прошло");
  await setFoodNote(second, "ок");
  assert.deepEqual((await read())[second], { id: 2, eaten: [productMeal(1, 3), productMeal(2, 4)], note: "ок", noteId: 2 });
  await setFoodNote(first, "");
  assert.deepEqual((await read())[first], { id: 1, eaten: [productMeal(1, 1)], note: "" });
  await removeEaten(third, 5);
  assert.deepEqual(Object.keys(await read()), [first, second]);
  await setFoodNote(third, "ок");
  await setFoodNote(third, "");
  assert.deepEqual(Object.keys(await read()), [first, second]);
});

test("removing a serving after another tab edits the day still removes the chosen row", async t => {
  await testDatabase(t);
  await seedJournal();
  const date = "2026-11-02";
  await logEaten(date, productMeal(1));
  const { id, eaten } = (await readLog(date, date))[date];

  await removeEaten(date, eaten[0].mealId);
  await removeEaten(date, eaten[2].mealId);
  assert.deepEqual((await readLog(date, date))[date].eaten, [eaten[1]]);
  await setFoodNote(date, "", id);
  await removeEaten(date, eaten[1].mealId);
  await setFoodNote(date, "new day");
  assert.equal(await setFoodNote(date, "from an older tab", id), false);
  assert.equal((await readLog(date, date))[date].note, "new day");
});

for (const [name, call] of [
  ["meal date", () => logEaten("not a date", productMeal(1))],
  ["meal ID", () => removeEaten("2026-11-02", -1)],
  ["note text", () => setFoodNote("2026-11-02", 0)],
  ["mark name", () => saveMarks([{ icon: "A", name: " " }])],
  ["training task", () => setTrainingTask("")],
]) test("invalid " + name + " leaves the journal and its settings intact", async t => {
  const { image } = await testDatabase(t);
  await seedTasks({ 5: { name: "Walk" }, 9: { name: "Swim" } });
  await seedFoodSettings(FOOD);
  await seedJournal();
  const before = image();
  assert.equal(await call(), false);
  assert.equal(image(), before);
  assert.deepEqual(await readFoodSettings(), FOOD);
});

test("foodWeek: a row per day: what was eaten with its marks, the marks counted, each "
  + "journal's level after its lag, the courses on, the note", () => {
  const marks = [...DEFAULT_MARKS];
  const entries = new Map([["2026-11-03", { level: 2, reasons: ["🍰"] }]]);
  const journals = [{ path: "J/Skin.md", name: "Skin", lag: 1, entries }];
  // a stored course; АЕ has no ranges: 1-90, as the course's grid shows it
  const courses = [forFood(asCourse({ start: "2026-11-02", meds: [
    { name: "мастодинон", code: "МА", times: ["morning", "evening"], ranges: [{ from: 1, to: 10 }] },
    { name: "баксет", code: "БА", times: [], ranges: [{ from: 1, to: 1 }] }, { name: "аевит", code: "АЕ" },
  ], marks: { "2026-11-02": { "МА☀️": { id: 1, mark: "✅" }, "БА": { id: 2, mark: "❌" } } } }, 1))];
  const days = ["2026-11-02", "2026-11-03"];
  const [mon, tue] =
    new FoodJournal({ items, dishes: [], marks, log: LOG, journals, courses }).week(days);

  assert.deepEqual(mon.items.map(i => [i.id, i.name, i.icons]),
    [[1, "каша с 4 ч", "🍫"], [2, "кофе с бзм", "🥛↓"]]);
  assert.deepEqual(mon.counts, { 1: 1, 2: 0, 3: 1 });
  // the next day's
  assert.deepEqual(mon.journals, [{ name: "Skin", level: 2, reasons: ["🍰"], on: "2026-11-03" }]);
  // the course's medicines on that day: a short code each, the full name for its tip
  assert.deepEqual(mon.courses, [{ id: 1, name: "мастодинон, баксет, аевит", meds: [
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
  const courses = [forFood(asCourse({ start: "2026-11-02", marks: {}, meds: [
    { name: "мастодинон", code: "МА", times: [], ranges: [{ from: 1, to: 2 }, { from: 5, to: 6 }] },
    { name: "аевит", code: "АЕ", times: [], ranges: [{ from: 1, to: 6 }] },
  ] }, 1))];
  const days = ["2026-11-01", "2026-11-02", "2026-11-04", "2026-11-06", "2026-11-07", "2026-11-08"];
  const rows = new FoodJournal({ items: [], dishes: [], marks: [...DEFAULT_MARKS], log: {}, journals: [], courses }).week(days);

  assert.deepEqual(rows.map(r => r.courses.flatMap(c => c.meds.map(m => m.code))),
    [[], ["МА", "АЕ"], ["АЕ"], ["МА", "АЕ"], ["МА", "АЕ"], []]);
});

test("food choices show the replacement set; day counts use only the main ingredient", () => {
  const date = "2026-11-20";
  const data = { items, dishes: [{ id: 1, record: { name: "Meal", ingredients: [
    { item: 1, amount: { value: 100, unit: "g" }, alt: [
      { item: 2, amount: { value: 50, unit: "g" } }, { item: 9, amount: null },
    ] },
  ] } }], marks: DEFAULT_MARKS, log: { [date]: { eaten: [dishMeal(1)] } } };
  const choice = new FoodJournal({ ...data, today: date }).choices(new Map()).find(c => c.kind === "dish" && c.id === 1);
  assert.deepEqual(choice.ingredients, [`${items[0].name} / ${items[1].name} + 9`]);
  const [day] = new FoodJournal({ ...data, journals: [], courses: [] }).week([date]);
  assert.deepEqual(day.counts, { 1: 1, 2: 0, 3: 0 });
  const [gone] = Dish.list(data);
  assert.equal(gone.missing, true);
  assert.deepEqual(gone.ingredients[0],
    { item: 1, name: items[0].name, amount: { value: 100, unit: "g" }, alt: [
      { item: 2, name: items[1].name, amount: { value: 50, unit: "g" } }, { item: 9, name: "9", amount: null, missing: true },
    ] });
});
