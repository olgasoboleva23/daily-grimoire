import { Dish, portionIngredients, totalAmounts } from "#/entities/dish/index.js";
import { FoodDay } from "#/entities/food-log/index.js";
import { t } from "#/shared/i18n/index.js";
import { FoodJournal } from "./foodJournal.js";

// A recipe is one batch, however many dates share it.
export class MealWeek {
  static slots = ["breakfast", "first", "second", "dinner", "snack"];

  constructor(plans, dates, catalog, today) {
    const menu = new FoodJournal(catalog).menu(true);
    const marks = new Map(catalog.marks.map(m => [m.id, m]));
    this.count = 0;
    this.cooks = [];
    this.rows = MealWeek.slots.map(slot => {
      const cells = [];
      const cards = plans.filter(plan => plan.slot === slot);

      for (let i = 0; i < dates.length;) {
        const date = dates[i];
        const plan = cards.find(card => card.from <= date && card.to >= date);

        if (!plan) {
          cells.push({ date, column: i++, span: 1 });
          continue;
        }

        const days = plan.days.filter(day => dates.includes(day.date));

        if (!days.length) throw new Error(t("app.status.changed"));
        const item = menu.get(FoodDay.itemKey(plan.item));
        const labels = item?.marks.map(id => marks.get(id)).filter(Boolean) ?? [];
        const cooking = plan.item.kind === "dish" && ["first", "second", "dinner"].includes(slot);
        const cell = {
          plan, days, date, column: i, span: days.length, cooking,
          name: item?.name ?? String(plan.item.id),
          marks: labels.map(mark => mark.icon + " " + mark.name).join(", "),
          ingredients: item?.ingredients.length ?? 0,
        };

        if (cooking && date === plan.from) this.cooks.push(cell);
        cells.push(cell);
        this.count += days.length;
        i += days.length;
      }

      return { slot, cells };
    });
    this.remaining = this.cooks.filter(c => c.date >= today && c.days[0].status === "planned")
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  products(catalog, entries, cooks = this.remaining) {
    const listed = new Set(Object.values(entries ?? {}).filter(e => !e.done).map(e => e.item));
    const products = new Map();
    const recipes = new Map(Dish.list(catalog).map(dish => [dish.id, dish]));

    for (const { plan, date } of cooks) {
      const recipe = recipes.get(plan.item.id);

      if (!recipe) continue;
      const dish = [recipe.name, date, t("food.plan." + plan.slot)].join(" · ");

      for (const { item, name, amount, missing } of portionIngredients(recipe.ingredients, 1)) {
        if (missing) continue;
        if (!products.has(item))
          products.set(item, { item, name, requests: [], listed: listed.has(item) });
        const product = products.get(item);

        product.requests.push({ item, dish, amount });
      }
    }

    return [...products.values()].map(p => ({
      ...p, amount: totalAmounts(p.requests.map(r => r.amount)),
      sources: p.requests.map(r => r.dish).join(", ")
        + (p.listed ? " · " + t("food.plan.listed") : ""),
    }));
  }
}
