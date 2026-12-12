// The meals and note recorded on a single journal date.
import { DbModel } from "#/shared/db/dbModel.js";
import { between, countDistinct, eq, sql } from "drizzle-orm";
import { food_days as days, food_meals as meals } from "#/shared/db/tables.js";

export class FoodDay extends DbModel {
  static scope = "food";
  static table = days;

  static readWindow(orm, { from, to }) {
    const rows = orm.select({ dayId: days.id, date: days.date, note: days.note,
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

  static frequency(from, to) {
    return this.read(orm => {
      const rows = orm.select({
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

  static itemKey({ kind, id }) { return `${kind}:${id}`; }

  get eaten() { return this.record?.eaten ?? []; }
  get note() { return this.record?.note ?? ""; }
}
