import { FoodMeal } from "../model/foodMeal.js";
import { FoodMark } from "../model/foodMark.js";
import { Product } from "#/entities/product/@x/food-log.js";
import { Dish } from "#/entities/dish/@x/food-log.js";
import { and, between, countDistinct, eq, inArray, isNotNull, notExists, sql } from "drizzle-orm";
import { say } from "#/shared/ui/notice.js";
import {
  nextPosition, food_days as days, food_meals as meals,
  food_settings as settings, food_marks as marks,
} from "#/shared/db/index.js";
import * as contract from "../contract/food.js";
import { FoodSettings } from "../model/foodSettings.js";
import { FoodDay } from "../model/foodDay.js";

export function readFoodSettings() {
  const row = FoodSettings.find(1);
  const activeMarks = FoodMark.select({ id: marks.id, icon: marks.icon, name: marks.name })
    .from(marks)
    .where(isNotNull(marks.position)).orderBy(marks.position).all();
  const task = row?.training_task_id;

  return new FoodSettings({ marks: activeMarks, ...(task != null && { task }) }, 1);
}

export function readFoodRange({ from, to }) {
  const rows = FoodDay.select({ dayId: days.id, date: days.date, note: days.note,
    mealId: meals.id, product: meals.product_id,
    dish: meals.dish_id }).from(days).leftJoin(meals, eq(meals.food_day_id, days.id))
    .where(between(days.date, from, to)).orderBy(days.date, meals.position).all();
  const records = new Map();

  for (const { dayId, date, note, mealId, product, dish } of rows) {
    if (!records.has(date)) records.set(date, { id: dayId, note, eaten: [] });
    if (product !== null) records.get(date).eaten.push({ mealId, kind: "product", id: product });
    else if (dish !== null) records.get(date).eaten.push({ mealId, kind: "dish", id: dish });
  }

  return Object.fromEntries(records);
}

export function readFoodFrequency(from, to) {
  return FoodDay.read(() => {
    const rows = FoodMeal.select({
      product: meals.product_id, dish: meals.dish_id, count: countDistinct(days.id),
      last: sql`max(${days.date}) filter (where ${between(days.date, from, to)})`,
    }).from(meals).innerJoin(days, eq(days.id, meals.food_day_id))
      .groupBy(meals.product_id, meals.dish_id).all();

    return new Map(rows.map(({ product, dish, count, last }) => {
      const item = product !== null ? { kind: "product", id: product }
        : { kind: "dish", id: dish };

      return [FoodDay.itemKey(item), { item, count, last }];
    }));
  });
}

function pruneDay(date) {
  const servings = FoodMeal.select({ id: meals.id })
    .from(meals).where(eq(meals.food_day_id, days.id));

  FoodDay.delete(days)
    .where(and(eq(days.date, date), eq(days.note, ""), notExists(servings))).run();
}

export function logEaten(date, item) {
  const result = contract.eaten({ ...item, date });

  if (!result.valid) return say(result.problem);
  const { kind, id } = result.value;

  return FoodDay.transaction(() => {
    const model = kind === "product" ? Product : Dish;
    const { table } = model;

    if (!model.select({ id: table.id }).from(table).where(eq(table.id, id)).get()) return false;
    const day = FoodDay.select({ id: days.id }).from(days).where(eq(days.date, date)).get()
      ?? FoodDay.insert(days).values({ date }).returning({ id: days.id }).get();
    const position = nextPosition(FoodMeal, eq(meals.food_day_id, day.id));

    FoodMeal.insert(meals).values({ food_day_id: day.id, position,
      ...(kind === "product" ? { product_id: id } : { dish_id: id }) }).run();
    return true;
  });
}

export function removeEaten(date, mealId) {
  const result = contract.removal({ date, mealId });

  if (!result.valid) return say(result.problem);

  return FoodDay.transaction(() => {
    const day = FoodDay.select({ id: days.id }).from(days).where(eq(days.date, date));
    const removed = FoodMeal.delete(meals)
      .where(and(eq(meals.id, mealId), eq(meals.food_day_id, day)))
      .returning({ id: meals.id }).get();

    if (!removed) return false;
    pruneDay(date);
    return true;
  });
}

export function setFoodNote(date, text, dayId) {
  const result = contract.note({ date, text });

  if (!result.valid) return say(result.problem);
  const note = result.value.text;

  return FoodDay.transaction(() => {
    if (dayId != null) {
      const updated = FoodDay.updateTable(days).set({ note })
        .where(and(eq(days.id, dayId), eq(days.date, date))).returning({ id: days.id }).get();

      if (!updated) return false;
    } else FoodDay.insert(days).values({ date, note })
      .onConflictDoUpdate({ target: days.date, set: { note } }).run();
    if (!note) pruneDay(date);
    return true;
  });
}


function writeMarks(next) {
  const current = FoodMark.select().from(marks).where(isNotNull(marks.position)).all();
  const remaining = new Map(current.map(mark => [mark.id, mark]));

  for (const [position, { id, icon, name }] of next.entries()) {
    const old = remaining.get(id);
    remaining.delete(id);
    if (old?.position === position && old.icon === icon && old.name === name) continue;
    const fields = { position, icon, name };
    FoodMark.insert(marks).values({ ...fields, id: id ?? undefined })
      .onConflictDoUpdate({ target: marks.id, set: fields }).run();
  }

  if (remaining.size)
    FoodMark.updateTable(marks).set({ position: null })
      .where(inArray(marks.id, [...remaining.keys()])).run();
}

export function setTrainingTask(id) {
  const result = contract.trainingTask(id);

  if (!result.valid) return say(result.problem);
  const task = result.value;

  return FoodSettings.transaction(() => {
    FoodSettings.updateTable(settings)
      .set({ training_task_id: task }).where(eq(settings.id, 1)).run();
    return true;
  });
}

export function saveMarks(next) {
  const result = contract.marks(next);

  if (!result.valid) return say(result.problem);

  return FoodSettings.transaction(() => {
    writeMarks(result.value);
    return true;
  });
}
