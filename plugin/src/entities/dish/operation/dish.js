// Read and write a dish together with its type, ingredients and alternatives.
import { DishIngredient } from "../model/dishIngredient.js";
import { DishIngredientAlternative } from "../model/dishIngredientAlternative.js";
import { DishType } from "#/shared/config/index.js";
import { and, eq, inArray, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  dish_ingredients as ingredientTable,
  dishes as recipeTable, dish_types as types,
  dish_ingredient_alternatives as replacementTable,
} from "#/shared/db/index.js";
import { fail } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/dish.js";
import { Dish } from "../model/dish.js";

const alternative = alias(ingredientTable, "replacement");
const changed = "dish could not be saved. Open it again to edit.";
const changedIngredient = "Ingredient changed. Open the dish again.";
const missingDishProduct = "An ingredient or alternative product no longer exists";

export class DishOperations extends RecordOperations {
  static #foreignKeyErrorCode = "SQLITE_CONSTRAINT_FOREIGNKEY";
  static #foreignKeyErrorText = "FOREIGN KEY constraint failed";

  missingRecordMessage = changed;
  changedRecordMessage = changed;

  static index() {
    return Dish.read(() => DishOperations.#recipes());
  }

  static #recipes(condition = undefined) {
    const replacementUse = DishIngredientAlternative.select({ id: replacementTable.id })
      .from(replacementTable)
      .where(eq(replacementTable.alternative_id, ingredientTable.id));
    const rows = Dish.select({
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
        ingredient = this.#ingredient(main);
        recipes.get(id).ingredients.push(ingredient);
        previousId = main.id;
      }

      if (replacement) (ingredient.alt ??= []).push(this.#ingredient(replacement));
    }

    return Array.from(recipes, ([id, record]) => ({ id, record }));
  }

  static #ingredient({ id, product_id: item, amount_value: value, amount_to: to, amount_unit: unit,
    amount_text: text, is_approximate: approximate }) {
    if (text !== null) return { id, item, amount: { text } };
    if (value === null) return { id, item, amount: null };
    const fields = Object.entries({ value, to, unit,
      approximate });

    return { id, item, amount: Object.fromEntries(fields.filter(([, field]) => field !== null)) };
  }

  static #writeIngredients(id, ingredients) {
    const rows = DishIngredient.select({
      ingredient: ingredientTable, parent: replacementTable.ingredient_id,
    })
      .from(ingredientTable).leftJoin(replacementTable,
        eq(replacementTable.alternative_id, ingredientTable.id))
      .where(eq(ingredientTable.dish_id, id)).all();
    const existing = new Map(rows.map(row => [row.ingredient.id, row]));
    const save = ({ id: rowId, item, amount }, parent = null) => {
      const fields = { product_id: item, amount_value: amount?.value ?? null,
        amount_to: amount?.to ?? null, amount_unit: amount?.unit ?? null,
        amount_text: amount?.text ?? null,
        is_approximate: amount?.approximate ?? null };

      if (rowId == null) {
        return DishIngredient.insert(ingredientTable).values({ dish_id: id, ...fields })
          .returning({ id: ingredientTable.id }).get().id;
      }

      const old = existing.get(rowId);

      if (!old || old.parent !== parent) throw new Error(changedIngredient);
      existing.delete(rowId);
      if (Object.entries(fields).some(([key, value]) => old.ingredient[key] !== value))
        DishIngredient.updateTable(ingredientTable).set(fields)
          .where(eq(ingredientTable.id, rowId)).run();
      return rowId;
    };

    try {
      for (const line of ingredients) {
        const ingredient_id = save(line);

        for (const choice of line.alt ?? []) {
          const alternative_id = save(choice, ingredient_id);

          if (choice.id == null)
            DishIngredientAlternative.insert(replacementTable)
              .values({ ingredient_id, alternative_id }).run();
        }
      }

      if (existing.size)
        DishIngredient.delete(ingredientTable)
          .where(inArray(ingredientTable.id, [...existing.keys()])).run();
    } catch (error) {
      const cause = error.cause ?? error;

      if (cause.code !== this.#foreignKeyErrorCode &&
        !cause.message?.includes(this.#foreignKeyErrorText)) throw error;
      throw new Error(missingDishProduct, { cause: error });
    }
  }

  static saveRecord(id, record) {
    const { name, type, link = null, deleted = null } = record;
    let dish_type_id = null;

    if (type != null) {
      const existing = DishType.select({ id: types.id }).from(types)
        .where(eq(types.key, type)).get();
      dish_type_id = existing?.id ?? DishType.insert(types).values({ key: type })
        .returning({ id: types.id }).get().id;
    }

    const fields = { name, dish_type_id, link,
      is_archived: deleted };
    const row = Dish.insert(recipeTable).values({ id, ...fields })
      .onConflictDoUpdate({ target: recipeTable.id, set: fields })
      .returning({ id: recipeTable.id }).get();

    this.#writeIngredients(row.id, record.ingredients);
    return row.id;
  }

  static find(id) {
    return Dish.read(() => {
      const [dish] = this.#recipes(and(eq(recipeTable.id, id), Dish.available));

      return dish?.record ?? null;
    });
  }

  async #save(write, rejected) {
    try { return await write(); }
    catch (error) {
      if (![missingDishProduct, changedIngredient].includes(error?.message)) throw error;
      this.say(error.message);
      return rejected;
    }
  }

  addDish = values => this.#save(() => this.apply(contract.dish(values), value =>
    Dish.transaction(() => DishOperations.saveRecord(undefined, value)), null), null);

  editDish = (id, values, { before, offeredTypes } = {}) => {
    const check = current => {
      if (current.deleted) return fail(changed);
      const keepType = !values.type && current.type && offeredTypes
        && !offeredTypes.includes(current.type);

      return contract.dish(keepType ? { ...values, type: current.type } : values);
    };

    let problem;

    return this.#save(async () => {
      const saved = await Dish.transaction(() => {
        const [dish] = DishOperations.#recipes(eq(recipeTable.id, id));
        const current = dish?.record;
        const result = this.checkRecord(current, check, before ? { before } : {});

        if (result.valid) {
          DishOperations.saveRecord(id, { ...current, ...result.value });
          return true;
        }

        problem = result.problem;
        return false;
      });

      return saved || this.say(problem);
    }, false);
  };

  removeDish = async id =>
    await Dish.update(id, { is_archived: true }, Dish.available) || this.say(changed);
}

export const { addDish, editDish, removeDish } = new DishOperations(Dish);
