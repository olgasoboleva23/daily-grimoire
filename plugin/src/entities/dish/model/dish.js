// A dish with its product names, alternative ingredients and food marks.
import { byName } from "#/shared/lib/find.js";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { sql } from "drizzle-orm";
import { dishes } from "#/shared/db/tables.js";

export class Dish extends RecordModel {
  static scope = "dishes";
  static table = dishes;
  static available = sql`${dishes.is_archived} IS NOT 1`;

  static list({ items, dishes }) {
    const products = new Map(items.map(p => [p.id, p]));

    return dishes.map(({ id, record }) => new Dish(record, id, products)).sort(byName);
  }

  constructor(d, id, products) {
    super(d, id);
    const marks = new Set();
    let missing = false;
    const ingredients = d.ingredients.map(({ alt, ...line }) => {
      const product = products.get(line.item);
      const choices = Array.isArray(alt) ? alt.filter(choice => choice?.item) : [];
      const alternatives = choices.map(choice => {
        const replacement = products.get(choice.item);

        if (!replacement) missing = true;
        return { ...choice, ...(!replacement && { missing: true }),
          name: replacement?.name ?? String(choice.item) };
      });

      if (!product) missing = true;
      for (const tag of product?.marks ?? []) marks.add(tag);
      return { ...line, ...(!product && { missing: true }),
        name: product?.name ?? String(line.item), alt: alternatives };
    });

    this._ingredients = ingredients;
    this._marks = [...marks];
    this._missing = missing;
  }

  get name() { return this.record.name; }
  get type() { return this.record.type; }
  get link() { return this.record.link; }
  get deleted() { return this.record.deleted; }
  get ingredients() { return this._ingredients; }
  get marks() { return this._marks; }
  get missing() { return this._missing; }

  static ingredientText(ingredient) {
    if (!ingredient.alt.length) return ingredient.name;
    return `${ingredient.name} / ${ingredient.alt.map(a => a.name).join(" + ")}`;
  }
}
