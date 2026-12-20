import { and, between, eq, inArray } from "drizzle-orm";
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { addDays } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import {
  meal_plans as plans, meal_plan_days as days, isForeignKeyError,
} from "#/shared/db/index.js";
import { MealPlan } from "../model/mealPlan.js";
import { MealSlot } from "../model/mealSlot.js";
import { MealPlanDay } from "../model/mealPlanDay.js";
import { FoodMeal } from "../model/foodMeal.js";
import { FoodContract } from "../contract/food.js";
import { logEaten, removeEaten } from "./food.js";

export class MealPlanOperations extends RecordOperations {
  // Include both ends of a batch crossing the week so editing can keep the hidden dates.
  static index({ from, to, slotId }) {
    return MealPlan.read(() => {
      const visible = MealPlanDay.select({ id: days.plan_id }).where(and(
        between(days.date, from, to), slotId ? eq(days.slot_id, slotId) : undefined,
      ));

      return MealPlanOperations.#cards(inArray(plans.id, visible));
    });
  }

  static #cards(where) {
    const rows = MealPlan.select({ plan: plans, day: days })
      .innerJoin(days, eq(days.plan_id, plans.id)).where(where)
      .orderBy(days.date, plans.id).all();
    const cards = new Map();

    for (const { plan, day } of rows) {
      if (!cards.has(plan.id)) cards.set(plan.id, new MealPlan(plan, []));
      cards.get(plan.id).days.push(new MealPlanDay(day));
    }

    return [...cards.values()];
  }

  static current(plan) {
    const [saved] = this.#cards(eq(plans.id, plan.id));

    return saved && RecordOperations.matches(saved.record, plan.record)
      && RecordOperations.matches(saved.days, plan.days, items => items.map(day => day.record));
  }

  static #write(change) {
    return MealPlan.transaction(change).catch(error => {
      const message = (error.cause ?? error).message;

      if (isForeignKeyError(error)
        || message.startsWith("UNIQUE constraint failed: meal_plan_days"))
        return say(t("app.status.changed"));
      throw error;
    });
  }

  static #fields({ kind, id }) {
    return { dish_id: kind === "dish" ? id : null, product_id: kind === "product" ? id : null };
  }

  static #insert(slotId, item) {
    return MealPlan.insert().values({ slot_id: slotId, ...this.#fields(item) })
      .returning().get().id;
  }

  static #fill(id, slotId, from, to) {
    for (let date = from; date <= to; date = addDays(date, 1)) {
      MealPlanDay.insert().values({ plan_id: id, slot_id: slotId, date }).run();
      if (date === to) break;
    }
  }

  static add(slotId, date, item) {
    const input = FoodContract.plan({ slotId, date, kind: item.kind, id: item.id });

    if (!input.valid) return say(input.problem);
    return this.#write(() => {
      if (!MealSlot.active(slotId)) return say(t("app.status.changed"));
      const id = this.#insert(slotId, item);

      this.#fill(id, slotId, date, date);
      return id;
    });
  }

  static status(plan, day, status) {
    const input = FoodContract.status(status);

    if (!input.valid) return say(input.problem);
    return this.#write(() => {
      const current = MealPlanDay.find(day.id);

      if (!current || current.plan_id !== plan.id || !RecordOperations.matches(current, day.record)
        || !RecordOperations.matches(MealPlan.find(plan.id), plan.record))
        return say(t("app.status.changed"));
      if (status === day.status) return true;
      if (current.meal_id && !removeEaten(day.date, current.meal_id)) return false;
      const meal = status === "eaten" ? logEaten(day.date, plan.item) : null;

      if (meal === false) return say(t("app.status.changed"));
      return MealPlanDay.update(day.id, { meal_id: meal, is_skipped: status === "skipped" });
    });
  }

  static replace(plan, item) {
    const input = FoodContract.plan({
      slotId: plan.slotId, date: plan.from, kind: item.kind, id: item.id,
    });

    if (!input.valid) return say(input.problem);
    return this.#write(() => {
      if (!this.current(plan)) return say(t("app.status.changed"));
      const fields = this.#fields(item);

      for (const day of plan.days)
        if (day.record.meal_id) FoodMeal.update(day.record.meal_id, fields);
      return MealPlan.update(plan.id, fields);
    });
  }

  // Keep day IDs and their serving links on both sides of a cleared interval.
  static #cut(plan, from, to) {
    const left = plan.from < from, right = plan.to > to;

    if (!left && !right) {
      MealPlan.delete().where(eq(plans.id, plan.id)).run();
      return;
    }

    MealPlanDay.delete().where(and(eq(days.plan_id, plan.id), between(days.date, from, to))).run();
    if (left && right) {
      const id = this.#insert(plan.slotId, plan.item);

      MealPlanDay.updateTable().set({ plan_id: id })
        .where(and(eq(days.plan_id, plan.id), between(days.date, addDays(to, 1), plan.to))).run();
    }
  }

  static clear(plan, day) {
    return this.#write(() => {
      if (!this.current(plan) || !plan.days.some(d => d.id === day.id && d.date === day.date))
        return say(t("app.status.changed"));
      this.#cut(plan, day.date, day.date);
      return true;
    });
  }

  static #matches(range, expected) {
    const actual = this.index(range);

    return RecordOperations.matches(actual, expected, cards => cards.map(card =>
      [card.record, card.days.map(day => day.record)]));
  }

  static resize(plan, to, replace = []) {
    const result = FoodContract.end(plan.from, to);

    if (!result.valid) return say(result.problem);
    return this.#write(() => {
      if (!this.current(plan)) return say(t("app.status.changed"));
      if (!MealSlot.active(plan.slotId)) return say(t("app.status.changed"));
      if (to < plan.to) this.#cut(plan, addDays(to, 1), plan.to);
      if (to > plan.to) {
        const from = addDays(plan.to, 1);

        if (!this.#matches({ from, to, slotId: plan.slotId }, replace))
          return say(t("app.status.changed"));
        for (const card of replace) this.#cut(card, from, to);
        this.#fill(plan.id, plan.slotId, from, to);
      }

      return true;
    });
  }

  static copyWeek(from, expected) {
    const result = FoodContract.end(from, from);

    if (!result.valid) return say(result.problem);
    return this.#write(() => {
      const to = addDays(from, 6);
      const active = new Set(MealSlot.all().filter(s => !s.is_archived).map(s => s.id));
      const source = this.index({ from: addDays(from, -7), to: addDays(from, -1) })
        .filter(plan => active.has(plan.slotId));

      if (!source.length) return say(t("food.plan.empty"));
      if (!this.#matches({ from, to }, expected)) return say(t("app.status.changed"));
      for (const plan of expected)
        if (active.has(plan.slotId)) this.#cut(plan, from, to);
      for (const plan of source) {
        const start = addDays(plan.from, 7), end = addDays(plan.to, 7);
        const id = this.#insert(plan.slotId, plan.item);

        this.#fill(id, plan.slotId, start < from ? from : start, end > to ? to : end);
      }

      return true;
    });
  }
}
