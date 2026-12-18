import { t } from "#/shared/i18n/index.js";
import { FoodMeal } from "../model/foodMeal.js";
import { FoodMark } from "../model/foodMark.js";
import { Note, NoteOperations } from "#/entities/note/@x/food-log.js";
import { Product } from "#/entities/product/@x/food-log.js";
import { Dish } from "#/entities/dish/@x/food-log.js";
import { and, between, countDistinct, eq, inArray, isNotNull, notExists, sql } from "drizzle-orm";
import { say } from "#/shared/ui/notice.js";
import {
  isForeignKeyError, nextPosition, food_days as days, food_meals as meals,
  food_marks as marks, notes,
} from "#/shared/db/index.js";
import { FoodContract } from "../contract/food.js";
import { FoodSettings } from "../model/foodSettings.js";
import { FoodDay } from "../model/foodDay.js";

class FoodOperations {
  static readFoodSettings() {
    const row = FoodSettings.find(1);
    const activeMarks = FoodMark.select({ id: marks.id, icon: marks.icon, name: marks.name })
      .where(isNotNull(marks.position)).orderBy(marks.position).all();
    const task = row?.training_task_id;

    return new FoodSettings({ marks: activeMarks, ...(task != null && { task }) }, 1);
  }

  static readFoodRange({ from, to }) {
    const rows = FoodDay.select({
      dayId: days.id, date: days.date, noteId: notes.id, note: notes.text,
      mealId: meals.id, product: meals.product_id, dish: meals.dish_id,
    })
      .leftJoin(notes, Note.memoFor("food_day", days.id))
      .leftJoin(meals, eq(meals.food_day_id, days.id))
      .where(between(days.date, from, to)).orderBy(days.date, meals.position).all();
    const records = new Map();

    for (const { dayId, date, noteId, note, mealId, product, dish } of rows) {
      if (!records.has(date)) records.set(date, { id: dayId, note: note ?? "",
        ...(noteId != null && { noteId }), eaten: [] });
      if (product !== null) records.get(date).eaten.push({ mealId, kind: "product", id: product });
      else if (dish !== null) records.get(date).eaten.push({ mealId, kind: "dish", id: dish });
    }

    return Object.fromEntries(records);
  }

  static readFoodFrequency(from, to) {
    return FoodDay.read(() => {
      const rows = FoodMeal.select({
        product: meals.product_id, dish: meals.dish_id, count: countDistinct(days.id),
        last: sql`max(${days.date}) filter (where ${between(days.date, from, to)})`,
      }).innerJoin(days, eq(days.id, meals.food_day_id))
        .groupBy(meals.product_id, meals.dish_id).all();

      return new Map(rows.map(({ product, dish, count, last }) => {
        const item = product !== null ? { kind: "product", id: product }
          : { kind: "dish", id: dish };

        return [FoodDay.itemKey(item), { item, count, last }];
      }));
    });
  }

  static #pruneDay(date) {
    const servings = FoodMeal.select({ id: meals.id }).where(eq(meals.food_day_id, days.id));

    const memo = Note.select({ id: notes.id }).where(Note.memoFor("food_day", days.id));

    FoodDay.delete()
      .where(and(eq(days.date, date), notExists(memo), notExists(servings))).run();
  }

  static logEaten(date, item) {
    const result = FoodContract.logEaten({ ...item, date });

    if (!result.valid) return say(result.problem);
    const { kind, id } = result.value;

    return FoodDay.transaction(() => {
      const model = kind === "product" ? Product : Dish;
      const { table } = model;

      if (!model.select({ id: table.id }).where(eq(table.id, id)).get()) return false;
      const day = FoodDay.select({ id: days.id }).where(eq(days.date, date)).get()
        ?? FoodDay.insert().values({ date }).returning({ id: days.id }).get();
      const position = nextPosition(FoodMeal, eq(meals.food_day_id, day.id));

      FoodMeal.insert().values({ food_day_id: day.id, position,
        ...(kind === "product" ? { product_id: id } : { dish_id: id }) }).run();
      return true;
    });
  }

  static removeEaten(date, mealId) {
    const result = FoodContract.removeEaten({ date, mealId });

    if (!result.valid) return say(result.problem);

    return FoodDay.transaction(() => {
      const day = FoodDay.select({ id: days.id }).where(eq(days.date, date));
      const removed = FoodMeal.delete()
        .where(and(eq(meals.id, mealId), eq(meals.food_day_id, day)))
        .returning({ id: meals.id }).get();

      if (!removed) return false;
      FoodOperations.#pruneDay(date);
      return true;
    });
  }

  static setFoodNote(date, text, dayId, noteId = undefined) {
    const result = FoodContract.setNote({ date, text });

    if (!result.valid) return say(result.problem);
    const note = result.value.text;

    return FoodDay.transaction(() => {
      const day = FoodDay.select({ id: days.id }).where(eq(days.date, date)).get();

      if (dayId != null && day?.id !== dayId) return false;
      if (!day && !note) return noteId == null;
      const id = day?.id ?? FoodDay.insert().values({ date }).returning({ id: days.id }).get().id;
      const saved = NoteOperations.saveMemo({
        target: { kind: "food_day", id }, text: note, noteId,
      });

      if (!saved) return say(t("app.status.changed"));
      if (!note) FoodOperations.#pruneDay(date);
      return true;
    });
  }

  static #writeMarks(next) {
    const current = FoodMark.select().where(isNotNull(marks.position)).all();
    const remaining = new Map(current.map(mark => [mark.id, mark]));

    for (const [position, { id, icon, name }] of next.entries()) {
      const old = remaining.get(id);
      remaining.delete(id);
      const fields = { position, icon, name };

      if (old) FoodMark.updateChanged(id, fields, old);
      else FoodMark.insert().values({ ...fields, id: id ?? undefined })
        .onConflictDoUpdate({ target: marks.id, set: fields }).run();
    }

    if (remaining.size)
      FoodMark.updateTable().set({ position: null })
        .where(inArray(marks.id, [...remaining.keys()])).run();
  }

  static async setTrainingTask(id) {
    const result = FoodContract.setTrainingTask(id);

    if (!result.valid) return say(result.problem);
    try {
      return await FoodSettings.update(1, { training_task_id: result.value });
    } catch (error) {
      if (!isForeignKeyError(error)) throw error;
      return say(t("planning.tasks.taskChanged"));
    }
  }

  static saveMarks(next) {
    const result = FoodContract.saveMarks(next);

    if (!result.valid) return say(result.problem);

    return FoodSettings.transaction(() => {
      FoodOperations.#writeMarks(result.value);
      return true;
    });
  }
}

export const {
  readFoodSettings, readFoodRange, readFoodFrequency,
  logEaten, removeEaten, setFoodNote, setTrainingTask, saveMarks,
} = FoodOperations;
