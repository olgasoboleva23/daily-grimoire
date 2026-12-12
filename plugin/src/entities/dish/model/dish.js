// A dish with its product names, alternative ingredients and food marks.
import { byName } from "#/shared/lib/find.js";
import { DbModel } from "#/shared/db/dbModel.js";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  dish_ingredients as ingredientTable,
  dishes as recipeTable, dish_types as types,
  dish_ingredient_alternatives as replacementTable,
} from "#/shared/db/tables.js";

const alternative = alias(ingredientTable, "replacement");

export const changedIngredient = "Ingredient changed. Open the dish again.";

export const missingDishProduct = "An ingredient or alternative product no longer exists";

export class Dish extends DbModel {
  static scope = "dishes";
  static table = recipeTable;
  static #foreignKeyErrorCode = "SQLITE_CONSTRAINT_FOREIGNKEY";
  static #foreignKeyErrorText = "FOREIGN KEY constraint failed";

  static readAll(orm, condition) {
    const replacementUse = orm.select({ id: replacementTable.id }).from(replacementTable)
      .where(eq(replacementTable.alternative_id, ingredientTable.id));
    const rows = orm.select({
      recipe: recipeTable, type: types.key, main: ingredientTable, alternative,
    })
      .from(recipeTable).leftJoin(types, eq(types.id, recipeTable.dish_type_id))
      .leftJoin(ingredientTable, and(
        eq(ingredientTable.dish_id, recipeTable.id), notExists(replacementUse),
      ))
      .leftJoin(replacementTable, eq(replacementTable.ingredient_id, ingredientTable.id))
      .leftJoin(alternative, eq(alternative.id, replacementTable.alternative_id))
      .where(condition).orderBy(recipeTable.id, ingredientTable.id, alternative.id).all();
    const recipes = new Map();
    let previousId, ingredient;

    for (const { recipe, type, main, alternative: replacement } of rows) {
      const { id, name, link, is_archived } = recipe;

      if (!recipes.has(id)) recipes.set(id, {
        name, ...(type !== null && { type }), ...(link !== null && { link }),
        ...(is_archived !== null && { deleted: is_archived }), ingredients: [],
      });
      if (!main) continue;

      if (previousId !== main.id) {
        ingredient = this.ingredient(main);
        recipes.get(id).ingredients.push(ingredient);
        previousId = main.id;
      }

      if (replacement) (ingredient.alt ??= []).push(this.ingredient(replacement));
    }

    return Array.from(recipes, ([id, record]) => ({ id, record }));
  }

  static ingredient({ id, product_id: item, amount_value: value, amount_to: to, amount_unit: unit,
    amount_text: text, is_approximate: approximate }) {
    if (text !== null) return { id, item, amount: { text } };
    if (value === null) return { id, item, amount: null };
    const fields = Object.entries({ value, to, unit,
      approximate });

    return { id, item, amount: Object.fromEntries(fields.filter(([, field]) => field !== null)) };
  }

  static writeIngredients(orm, id, ingredients) {
    const rows = orm.select({ ingredient: ingredientTable, parent: replacementTable.ingredient_id })
      .from(ingredientTable).leftJoin(replacementTable,
        eq(replacementTable.alternative_id, ingredientTable.id))
      .where(eq(ingredientTable.dish_id, id)).all();
    const existing = new Map(rows.map(row => [row.ingredient.id, row]));
    const save = ({ id: rowId, item, amount }, parent = null) => {
      const fields = { product_id: item, amount_value: amount?.value ?? null,
        amount_to: amount?.to ?? null, amount_unit: amount?.unit ?? null,
        amount_text: amount?.text ?? null,
        is_approximate: amount?.approximate ?? null };

      if (rowId == null) return orm.insert(ingredientTable).values({ dish_id: id, ...fields })
        .returning({ id: ingredientTable.id }).get().id;
      const old = existing.get(rowId);

      if (!old || old.parent !== parent) throw new Error(changedIngredient);
      existing.delete(rowId);
      if (Object.entries(fields).some(([key, value]) => old.ingredient[key] !== value))
        orm.update(ingredientTable).set(fields).where(eq(ingredientTable.id, rowId)).run();
      return rowId;
    };

    try {
      for (const line of ingredients) {
        const ingredient_id = save(line);

        for (const choice of line.alt ?? []) {
          const alternative_id = save(choice, ingredient_id);

          if (choice.id == null)
            orm.insert(replacementTable).values({ ingredient_id, alternative_id }).run();
        }
      }

      if (existing.size)
        orm.delete(ingredientTable).where(inArray(ingredientTable.id, [...existing.keys()])).run();
    } catch (error) {
      const cause = error.cause ?? error;

      if (cause.code !== this.#foreignKeyErrorCode &&
        !cause.message?.includes(this.#foreignKeyErrorText)) throw error;
      throw new Error(missingDishProduct, { cause: error });
    }
  }

  static save(orm, id, record, ingredientsChanged = true) {
    const { name, type, link = null, deleted = null } = record;
    let dish_type_id = null;

    if (type != null) {
      const existing = orm.select({ id: types.id }).from(types).where(eq(types.key, type)).get();
      dish_type_id = existing?.id ?? orm.insert(types).values({ key: type })
        .returning({ id: types.id }).get().id;
    }

    const fields = { name, dish_type_id, link,
      is_archived: deleted };
    const row = orm.insert(recipeTable).values({ id, ...fields })
      .onConflictDoUpdate({ target: recipeTable.id, set: fields })
      .returning({ id: recipeTable.id }).get();

    if (ingredientsChanged) this.writeIngredients(orm, row.id, record.ingredients);
    return row.id;
  }

  static find(id) {
    return this.read(orm => this.readAll(orm, and(eq(recipeTable.id, id),
      sql`${recipeTable.is_archived} IS NOT 1`))[0]?.record ?? null);
  }

  static add(record) {
    return this.transaction(orm => this.save(orm, undefined, record));
  }

  static update(id, edit) {
    return this.transaction(orm => {
      const current = this.readAll(orm, eq(recipeTable.id, id))[0]?.record;
      const record = current && edit(current);

      if (!record) return false;
      this.save(orm, id, record, record.ingredients !== current.ingredients);
      return true;
    });
  }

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
