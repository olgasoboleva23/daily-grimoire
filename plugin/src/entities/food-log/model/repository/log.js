import { and, between, countDistinct, desc, eq, notExists, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { dishes, food_days as days, food_meals as meals, products } from "#/shared/db/tables.js";
import { FoodDay } from "../foodDay.js";

export const readLog = (from, to) => Collection.read(({ orm }) => {
  const rows = orm.select({ date: days.date, note: days.note, product: meals.product_id,
    dish: meals.dish_id }).from(days).leftJoin(meals, eq(meals.food_day_id, days.id))
    .where(between(days.date, from, to)).orderBy(days.date, meals.position).all();
  const records = new Map();

  for (const { date, note, product, dish } of rows) {
    if (!records.has(date)) records.set(date, { note, eaten: [] });
    if (product !== null) records.get(date).eaten.push({ kind: "product", id: product });
    else if (dish !== null) records.get(date).eaten.push({ kind: "dish", id: dish });
  }

  return Object.fromEntries(records);
});

export const readFoodFrequency = (from, to) => Collection.read(({ orm }) => {
  const rows = orm.select({
    product: meals.product_id, dish: meals.dish_id, count: countDistinct(days.id),
    last: sql`max(${days.date}) filter (where ${between(days.date, from, to)})`,
  }).from(meals).innerJoin(days, eq(days.id, meals.food_day_id))
    .groupBy(meals.product_id, meals.dish_id).all();

  return new Map(rows.map(({ product, dish, count, last }) => {
    const item = product !== null ? { kind: "product", id: product } : { kind: "dish", id: dish };

    return [FoodDay.itemKey(item), { item, count, last }];
  }));
});

function pruneDay(orm, date) {
  const servings = orm.select({ id: meals.id }).from(meals).where(eq(meals.food_day_id, days.id));

  orm.delete(days).where(and(eq(days.date, date), eq(days.note, ""), notExists(servings))).run();
}

export function appendMeal({ date, kind, id }) {
  return Collection.write("food", ({ orm }) => {
    const table = kind === "product" ? products : dishes;

    if (!orm.select({ id: table.id }).from(table).where(eq(table.id, id)).get()) return false;
    const created = orm.insert(days).values({ date }).onConflictDoNothing()
      .returning({ id: days.id }).get();
    const day = created ?? orm.select({ id: days.id }).from(days).where(eq(days.date, date)).get();
    const last = orm.select({ position: meals.position }).from(meals)
      .where(eq(meals.food_day_id, day.id))
      .orderBy(desc(meals.position)).limit(1).get();

    orm.insert(meals).values({ food_day_id: day.id, position: (last?.position ?? -1) + 1,
      ...(kind === "product" ? { product_id: id } : { dish_id: id }) }).run();
    return true;
  });
}

export function deleteMeal({ date, index }) {
  return Collection.write("food", ({ orm }) => {
    const row = orm.select({ id: meals.id }).from(meals)
      .innerJoin(days, eq(days.id, meals.food_day_id))
      .where(eq(days.date, date)).orderBy(meals.position).limit(1).offset(index);
    const removed = orm.delete(meals).where(eq(meals.id, row)).returning({ id: meals.id }).get();

    if (!removed) return false;
    pruneDay(orm, date);
    return true;
  });
}

export function saveFoodNote({ date, text: note }) {
  return Collection.write("food", ({ orm }) => {
    orm.insert(days).values({ date, note })
      .onConflictDoUpdate({ target: days.date, set: { note } }).run();
    if (!note) pruneDay(orm, date);
    return true;
  });
}
