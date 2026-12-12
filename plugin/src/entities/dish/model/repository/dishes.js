// Dish records and reads for the catalog and recipe editor.
import { and, eq, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Collection } from "#/shared/db/collection.js";
import {
  dish_ingredients as ingredientTable,
  dishes as recipeTable, dish_types as types,
  dish_ingredient_alternatives as replacementTable,
} from "#/shared/db/tables.js";

const scope = "dishes";
const alternative = alias(ingredientTable, "replacement");

export const missingDishProduct = "An ingredient or alternative product no longer exists";

function readIngredient({ product_id: item, amount_value: value, amount_to: to, amount_unit: unit,
  amount_text: text, is_approximate: approximate }) {
  if (text !== null) return { item, amount: { text } };
  if (value === null) return { item, amount: null };
  const fields = Object.entries({ value, to, unit,
    approximate: approximate === null ? null : Boolean(approximate) });

  return { item, amount: Object.fromEntries(fields.filter(([, field]) => field !== null)) };
}

export function readDishRecords({ orm }, condition) {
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
      ...(is_archived !== null && { deleted: Boolean(is_archived) }), ingredients: [],
    });
    if (!main) continue;

    if (previousId !== main.id) {
      ingredient = readIngredient(main);
      recipes.get(id).ingredients.push(ingredient);
      previousId = main.id;
    }

    if (replacement) (ingredient.alt ??= []).push(readIngredient(replacement));
  }

  return Array.from(recipes, ([id, record]) => ({ id, record }));
}

function writeIngredients(orm, id, ingredients) {
  orm.delete(ingredientTable).where(eq(ingredientTable.dish_id, id)).run();
  const add = (product_id, amount) => {
    const { value, to, unit, text, approximate } = amount ?? {};

    return orm.insert(ingredientTable).values({
      dish_id: id, product_id, amount_value: value, amount_to: to, amount_unit: unit,
      amount_text: text,
      is_approximate: approximate == null ? approximate : Number(approximate),
    }).returning({ id: ingredientTable.id }).get().id;
  };

  try {
    for (const { item, amount, alt } of ingredients) {
      const ingredient_id = add(item, amount);

      for (const choice of alt ?? []) {
        if (!choice?.item) continue;
        const alternative_id = add(choice.item, choice.amount);

        orm.insert(replacementTable).values({ ingredient_id, alternative_id }).run();
      }
    }
  } catch (error) {
    const code = error.cause?.code ?? error.code;

    if (code !== "SQLITE_CONSTRAINT_FOREIGNKEY" &&
      !(error.cause ?? error).message?.includes("FOREIGN KEY constraint failed")) throw error;
    throw new Error(missingDishProduct, { cause: error });
  }
}

export function writeDish({ orm }, id, record, ingredientsChanged = true) {
  const { name, type, link = null, deleted = null } = record;
  let dish_type_id = null;

  if (type != null) {
    const existing = orm.select({ id: types.id }).from(types).where(eq(types.key, type)).get();
    dish_type_id = existing?.id ?? orm.insert(types).values({ key: type })
      .returning({ id: types.id }).get().id;
  }

  const fields = { name, dish_type_id, link,
    is_archived: deleted === null ? null : Number(deleted) };
  const row = orm.insert(recipeTable).values({ id, ...fields })
    .onConflictDoUpdate({ target: recipeTable.id, set: fields })
    .returning({ id: recipeTable.id }).get();

  if (ingredientsChanged) writeIngredients(orm, row.id, record.ingredients);
  return row.id;
}

const findDish = (rows, id) => readDishRecords(rows, eq(recipeTable.id, id))[0]?.record ?? null;

class DishCatalog {
  get = id => Collection.read(rows => findDish(rows, id));

  add = record => Collection.write(scope, rows => writeDish(rows, undefined, record));

  update = (id, edit) => Collection.write(scope, rows => {
    const current = findDish(rows, id);
    const record = current && edit(current);

    if (!record) return false;
    writeDish(rows, id, record, record.ingredients !== current.ingredients);
    return true;
  });
}

export const dishes = new DishCatalog();

export const readDishes = ({ includeDeleted = false } = {}) => Collection.read(rows =>
  readDishRecords(rows, includeDeleted ? undefined : sql`${recipeTable.is_archived} IS NOT 1`));

export async function readDish(id) {
  const record = await dishes.get(id);

  return record && !record.deleted ? record : null;
}
