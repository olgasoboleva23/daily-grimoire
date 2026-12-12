import { DishIngredient } from "#/entities/dish/model/dishIngredient.js";
import { DishIngredientAlternative } from "#/entities/dish/model/dishIngredientAlternative.js";
import { Product } from "#/entities/product/index.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Dish, DishOperations } from "#/entities/dish/index.js";
import { and, eq } from "drizzle-orm";
import { products, dish_ingredients, dish_ingredient_alternatives as links } from "#/shared/db/tables.js";
import { testDatabase } from "./stubs/database.mjs";

test("recipe alternatives link ingredient rows with their own quantities and order", async t => {
  await testDatabase(t);
  const recipe = {
    name: "Soup", deleted: false, ingredients: [
      { item: 2, amount: { value: 1, to: 2, unit: "tsp", approximate: false }, alt: [
        { item: 1, amount: { value: 0, unit: "g" } },
        { item: 3, amount: { text: "to taste" } },
      ] },
      { item: 1, amount: null },
      { item: 2, amount: null },
    ],
  };
  await Dish.transaction(() => {
    Product.insert().values([
      { id: 1, name: "Salt", type: "food", is_archived: true },
      { id: 2, name: "Pepper", type: "food" },
      { id: 3, name: "Paprika", type: "food" },
    ]).run();
    DishOperations.saveRecord(1, recipe);
    return true;
  });

  const stored = await DishOperations.find(1);
  const [pepper, salt, duplicate] = recipe.ingredients;
  assert.deepEqual(stored, { ...recipe, ingredients: [
    { ...pepper, id: 1, alt: pepper.alt.map((row, index) => ({ ...row, id: 2 + index })) },
    { ...salt, id: 4 }, { ...duplicate, id: 5 },
  ] });
  await Dish.read(() => {
    const ingredients = DishIngredient.select().orderBy(dish_ingredients.id).all();
    const alternatives = DishIngredientAlternative.select().orderBy(links.id).all();

    assert.deepEqual(ingredients.map(row => row.product_id), [2, 1, 3, 1, 2]);
    const [pepper, salt, paprika] = ingredients;
    assert.deepEqual(alternatives.map(row => [row.ingredient_id, row.alternative_id]),
      [[pepper.id, salt.id], [pepper.id, paprika.id]]);
  });
  await assert.rejects(Dish.transaction(() =>
    DishIngredient.updateTable().set({ amount_unit: "scoop" }).where(and(
      eq(dish_ingredients.dish_id, 1), eq(dish_ingredients.product_id, 1),
    )).run()), /CHECK constraint failed/);
  await assert.rejects(Product.transaction(() =>
    Product.updateTable().set({ type: "unknown" }).where(eq(products.id, 1)).run()),
  /CHECK constraint failed/);
});
