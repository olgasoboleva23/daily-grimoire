import { and, eq, inArray, isNotNull, notExists } from "drizzle-orm";
import { say } from "#/shared/ui/notice.js";
import { nextPosition } from "#/shared/db/query.js";
import {
  dishes, food_days as days, food_meals as meals, food_settings as settings, food_marks as marks,
  products,
} from "#/shared/db/tables.js";
import * as contract from "../contract/food.js";
import { FoodSettings } from "../model/foodSettings.js";
import { FoodDay } from "../model/foodDay.js";

function pruneDay(orm, date) {
  const servings = orm.select({ id: meals.id }).from(meals).where(eq(meals.food_day_id, days.id));

  orm.delete(days).where(and(eq(days.date, date), eq(days.note, ""), notExists(servings))).run();
}

export function logEaten(date, item) {
  const result = contract.eaten({ ...item, date });

  if (!result.valid) return say(result.problem);
  const { kind, id } = result.value;

  return FoodDay.transaction(orm => {
    const table = kind === "product" ? products : dishes;

    if (!orm.select({ id: table.id }).from(table).where(eq(table.id, id)).get()) return false;
    const day = orm.select({ id: days.id }).from(days).where(eq(days.date, date)).get()
      ?? orm.insert(days).values({ date }).returning({ id: days.id }).get();
    const position = nextPosition(orm, meals, eq(meals.food_day_id, day.id));

    orm.insert(meals).values({ food_day_id: day.id, position,
      ...(kind === "product" ? { product_id: id } : { dish_id: id }) }).run();
    return true;
  });
}

export function removeEaten(date, mealId) {
  const result = contract.removal({ date, mealId });

  if (!result.valid) return say(result.problem);

  return FoodDay.transaction(orm => {
    const day = orm.select({ id: days.id }).from(days).where(eq(days.date, date));
    const removed = orm.delete(meals).where(and(eq(meals.id, mealId), eq(meals.food_day_id, day)))
      .returning({ id: meals.id }).get();

    if (!removed) return false;
    pruneDay(orm, date);
    return true;
  });
}

export function setFoodNote(date, text, dayId) {
  const result = contract.note({ date, text });

  if (!result.valid) return say(result.problem);
  const note = result.value.text;

  return FoodDay.transaction(orm => {
    if (dayId != null) {
      const updated = orm.update(days).set({ note })
        .where(and(eq(days.id, dayId), eq(days.date, date))).returning({ id: days.id }).get();

      if (!updated) return false;
    } else orm.insert(days).values({ date, note })
      .onConflictDoUpdate({ target: days.date, set: { note } }).run();
    if (!note) pruneDay(orm, date);
    return true;
  });
}


function writeMarks(orm, next) {
  const current = orm.select().from(marks).where(isNotNull(marks.position)).all();
  const remaining = new Map(current.map(mark => [mark.id, mark]));

  for (const [position, { id, icon, name }] of next.entries()) {
    const old = remaining.get(id);
    remaining.delete(id);
    if (old?.position === position && old.icon === icon && old.name === name) continue;
    const fields = { position, icon, name };
    orm.insert(marks).values({ ...fields, id: id ?? undefined })
      .onConflictDoUpdate({ target: marks.id, set: fields }).run();
  }

  if (remaining.size)
    orm.update(marks).set({ position: null })
      .where(inArray(marks.id, [...remaining.keys()])).run();
}

export function setTrainingTask(id) {
  const result = contract.trainingTask(id);

  if (!result.valid) return say(result.problem);
  const task = result.value;

  return FoodSettings.transaction(orm => {
    orm.update(settings).set({ training_task_id: task }).where(eq(settings.id, 1)).run();
    return true;
  });
}

export function saveMarks(next) {
  const result = contract.marks(next);

  if (!result.valid) return say(result.problem);

  return FoodSettings.transaction(orm => {
    writeMarks(orm, result.value);
    return true;
  });
}
