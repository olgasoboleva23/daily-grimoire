import assert from "node:assert/strict";
import { test } from "node:test";
import { weekOf } from "#/shared/lib/dates.js";
import { MealWeek } from "#/pages/food/model/mealWeek.js";

const dates = weekOf("2026-12-19");
const slots = ["First", "Second", "Dinner"].map((name, i) =>
  ({ id: i + 2, name, is_cooking_enabled: true }));
const catalog = {
  items: [{ id: 1, name: "Peas", marks: [2] }],
  marks: [{ id: 2, icon: "●", name: "Legumes" }],
  dishes: ["Soup", "Salad"].map((name, i) => ({ id: i + 1, record: { name,
    ingredients: [{ item: 1, amount: { value: 100, unit: "g" } }] } })),
};
const plan = (slotId, id, days) => ({
  slotId, from: days[0], to: days.at(-1), item: { kind: "dish", id },
  days: days.map(date => ({ date, status: "planned" })),
});

test("count one pot over three lunches, and no extra cooking on the following Monday", () => {
  const soup = plan(2, 1, [...dates.slice(5), "2026-12-21"]);
  const salad = plan(3, 2, dates.slice(5));
  const week = new MealWeek([soup, salad], dates, catalog, dates[5], slots);

  assert.equal(week.count, 4);
  assert.equal(week.cooks.length, 2);
  assert.equal(week.cooks[0].marks, "● Legumes");
  const products = week.products(catalog, { 7: { item: 1, done: null } });

  assert.equal(products.length, 1);
  assert.equal(products[0].listed, true);
  assert.match(products[0].amount, /^200 /);
  assert.equal(products[0].requests.length, 2);
  const next = new MealWeek([soup], weekOf("2026-12-21"), catalog, dates[5], slots);

  assert.equal(next.count, 1);
  assert.equal(next.cooks.length, 0);
  assert.equal(next.products(catalog, {}).length, 0);
});

test("two pots of the same recipe on one day reach Harvest once each", async t => {
  const { testDatabase, seedMarket, readMarketRows } = await import("./stubs/database.mjs");
  const { writeShoppingList } = await import("#/entities/product/index.js");

  await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Peas", type: "food" } } });
  const meals = [2, 4].map(slot => plan(slot, 1, [dates[0]]));
  const [peas] = new MealWeek(meals, dates, catalog, dates[0], slots).products(catalog, {});

  await writeShoppingList(peas.requests);
  await writeShoppingList(peas.requests);
  const list = Object.values((await readMarketRows()).list);

  assert.equal(list.length, 1);
  assert.equal(list[0].needs.length, 2);
  assert.match(peas.amount, /^200 /);
});
