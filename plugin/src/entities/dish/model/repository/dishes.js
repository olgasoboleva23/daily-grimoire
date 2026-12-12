// Dish records and reads for the catalog and recipe editor.
import { and, eq, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Collection } from "#/shared/db/collection.js";
import { nextId } from "#/shared/lib/ids.js";
import {
  dish_ingredients as ingredientTable,
  dishes as recipeTable,
  dish_ingredient_alternatives as replacementTable,
} from "./tables.js";

const scope = "dishes";
const alternative = alias(ingredientTable, "replacement");

export const missingDishProduct = "An ingredient or alternative product no longer exists";

const dishFields = ({ name, type = null, link = null, deleted = null }) =>
  ({ name, type, link, is_archived: deleted === null ? null : Number(deleted) });

function readIngredient({ product_id: item, amount_value: value, amount_to: to, amount_unit: unit,
  amount_text: text, amount_approximate: approximate }) {
  if (text !== null) return { item, amount: { text } };
  if (value === null) return { item, amount: null };
  const fields = Object.entries({ value, to, unit,
    approximate: approximate === null ? null : Boolean(approximate) });

  return { item, amount: Object.fromEntries(fields.filter(([, field]) => field !== null)) };
}

export function readDishRecords({ orm }, id) {
  const replacementUse = orm.select({ position: replacementTable.alternative_position })
    .from(replacementTable).where(and(
      eq(replacementTable.dish_id, ingredientTable.dish_id),
      eq(replacementTable.alternative_position, ingredientTable.position),
    ));
  const rows = orm.select({ recipe: recipeTable, main: ingredientTable, alternative })
    .from(recipeTable)
    .leftJoin(ingredientTable, and(
      eq(ingredientTable.dish_id, recipeTable.id), notExists(replacementUse),
    ))
    .leftJoin(replacementTable, and(
      eq(replacementTable.dish_id, ingredientTable.dish_id),
      eq(replacementTable.ingredient_position, ingredientTable.position),
    ))
    .leftJoin(alternative, and(
      eq(alternative.dish_id, replacementTable.dish_id),
      eq(alternative.position, replacementTable.alternative_position),
    ))
    .where(id === undefined ? undefined : eq(recipeTable.id, id))
    .orderBy(
      sql`${recipeTable}.rowid`, ingredientTable.position, replacementTable.alternative_position,
    )
    .all();
  const recipes = new Map();

  for (const { recipe, main, alternative: replacement } of rows) {
    const { id, name, type, link, is_archived } = recipe;

    if (!recipes.has(id)) recipes.set(id, {
      name, ...(type !== null && { type }), ...(link !== null && { link }),
      ...(is_archived !== null && { deleted: Boolean(is_archived) }), ingredients: [],
    });
    if (!main) continue;

    const ingredients = recipes.get(id).ingredients;
    const ingredient = ingredients[main.position] ??= readIngredient(main);

    if (replacement) (ingredient.alt ??= []).push(readIngredient(replacement));
  }

  return Array.from(recipes, ([id, record]) => ({ id, record }));
}

function writeIngredients(orm, id, ingredients) {
  orm.delete(ingredientTable).where(eq(ingredientTable.dish_id, id)).run();
  const add = (product_id, amount, position) => {
    const { value, to, unit, text, approximate } = amount ?? {};

    orm.insert(ingredientTable).values({
      dish_id: id, position, product_id, amount_value: value, amount_to: to, amount_unit: unit,
      amount_text: text,
      amount_approximate: approximate == null ? approximate : Number(approximate),
    }).run();
  };

  let nextAlternative = ingredients.length;

  try {
    for (const [position, { item, amount, alt }] of ingredients.entries()) {
      add(item, amount, position);
      for (const choice of alt ?? []) {
        if (!choice?.item) continue;
        const alternativePosition = nextAlternative++;

        add(choice.item, choice.amount, alternativePosition);
        orm.insert(replacementTable).values({
          dish_id: id, ingredient_position: position, alternative_position: alternativePosition,
        }).run();
      }
    }
  } catch (error) {
    const code = error.cause?.code ?? error.code;

    if (code !== "SQLITE_CONSTRAINT_FOREIGNKEY") throw error;
    throw new Error(missingDishProduct, { cause: error });
  }
}

export function writeDish({ orm }, id, record, ingredientsChanged = true) {
  const fields = dishFields(record);

  orm.insert(recipeTable).values({ id, ...fields })
    .onConflictDoUpdate({ target: recipeTable.id, set: fields }).run();
  if (ingredientsChanged) writeIngredients(orm, id, record.ingredients);
}

const findDish = (rows, id) => readDishRecords(rows, id)[0]?.record ?? null;

class DishCatalog {
  get = id => Collection.read(rows => findDish(rows, id));

  add = (record, prefix) => Collection.write(scope, rows => {
    const records = rows.orm.select({ id: recipeTable.id }).from(recipeTable).all();
    const id = nextId(prefix, records.map(row => row.id));

    writeDish(rows, id, record);
    return id;
  });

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
  readDishRecords(rows).filter(({ record }) => includeDeleted || !record.deleted));

export async function readDish(id) {
  const record = await dishes.get(id);

  return record && !record.deleted ? record : null;
}
