import { and, between, countDistinct, desc, eq, notExists, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { dishes, food_days as days, food_meals as meals, products } from "#/shared/db/tables.js";

export const readLog = (from, to) => Collection.read(({ orm }) => {
  const rows = orm.select({ date: days.date, note: days.note, product: meals.product_id,
    dish: meals.dish_id }).from(days).leftJoin(meals, eq(meals.date, days.date))
    .where(between(days.date, from, to)).orderBy(days.date, meals.position).all();
  const records = new Map();

  for (const { date, note, product, dish } of rows) {
    if (!records.has(date)) records.set(date, { note, eaten: [] });
    const item = product ?? dish;

    if (item !== null) records.get(date).eaten.push(item);
  }

  return Object.fromEntries(records);
});

export const readFoodFrequency = (from, to) => Collection.read(({ orm }) => {
  const rows = orm.select({
    product: meals.product_id, dish: meals.dish_id, count: countDistinct(meals.date),
    last: sql`max(${meals.date}) filter (where ${between(meals.date, from, to)})`,
  }).from(meals).groupBy(meals.product_id, meals.dish_id).all();

  return new Map(rows.map(({ product, dish, count, last }) => {
    const item = product ?? dish;

    return [item, { item, count, last }];
  }));
});

function pruneDay(orm, date) {
  const servings = orm.select({ position: meals.position }).from(meals).where(eq(meals.date, date));

  orm.delete(days).where(and(eq(days.date, date), eq(days.note, ""), notExists(servings))).run();
}

export function appendMeal({ date, id }) {
  return Collection.write("food", ({ orm }) => {
    const product = orm.select({ id: products.id }).from(products).where(eq(products.id, id)).get();
    const dish = product ? null : orm.select({ id: dishes.id }).from(dishes)
      .where(eq(dishes.id, id)).get();

    if (!product && !dish) return false;
    const last = orm.select({ position: meals.position }).from(meals).where(eq(meals.date, date))
      .orderBy(desc(meals.position)).limit(1).get();

    orm.insert(days).values({ date }).onConflictDoNothing({ target: days.date }).run();
    orm.insert(meals).values({
      date, position: (last?.position ?? -1) + 1,
      product_id: product?.id ?? null, dish_id: dish?.id ?? null,
    }).run();
    return true;
  });
}

export function deleteMeal({ date, index }) {
  return Collection.write("food", ({ orm }) => {
    const position = orm.select({ position: meals.position }).from(meals)
      .where(eq(meals.date, date)).orderBy(meals.position).limit(1).offset(index);
    const removed = orm.delete(meals).where(and(eq(meals.date, date), eq(meals.position, position)))
      .returning({ position: meals.position }).get();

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
