// A dish with its product names, alternative ingredients and food marks.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { byName } from "#/shared/lib/find.js";

export class Dish extends RecordModel {
  static list({ items, dishes }) {
    const products = new Map(items.map(p => [p.id, p]));

    return dishes.map(({ id, record }) => new Dish(record, id, products)).sort(byName);
  }

  constructor(d, id, products) {
    super(d, id);
    const marks = new Set();
    let missing = false;
    const ingredients = d.ingredients.map(({ item, amount, alt }) => {
      const product = products.get(item);
      const choices = Array.isArray(alt) ? alt.filter(choice => choice?.item) : [];
      const alternatives = choices.map(({ item, amount }) => {
        const replacement = products.get(item);

        if (!replacement) missing = true;
        return { item, amount, ...(!replacement && { missing: true }),
          name: replacement?.name ?? String(item) };
      });

      if (!product) missing = true;
      for (const tag of product?.marks ?? []) marks.add(tag);
      return { item, amount, ...(!product && { missing: true }),
        name: product?.name ?? String(item), alt: alternatives };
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
