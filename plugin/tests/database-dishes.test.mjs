import assert from "node:assert/strict";
import { test } from "node:test";
import { readDish, writeDish } from "#/entities/dish/index.js";
import { and, eq } from "drizzle-orm";
import { products, dish_ingredients, dish_ingredient_alternatives as links } from "#/shared/db/tables.js";
import { Collection } from "#/shared/db/collection.js";
import { testDatabase } from "./stubs/database.mjs";

test("recipe alternatives link ingredient rows with their own quantities and order", async t => {
  await testDatabase(t);
  const recipe = {
    name: "Soup", deleted: false, ingredients: [
      { item: "m2", amount: { value: 1, to: 2, unit: "tsp", approximate: false }, alt: [
        { item: "m1", amount: { value: 0, unit: "g" } },
        { item: "m3", amount: { text: "to taste" } },
      ] },
      { item: "m1", amount: null },
      { item: "m2", amount: null },
    ],
  };
  await Collection.write("dishes", rows => {
    rows.orm.insert(products).values([
      { id: "m1", name: "Salt", type: "food", is_archived: 1 },
      { id: "m2", name: "Pepper", type: "food" },
      { id: "m3", name: "Paprika", type: "food" },
    ]).run();
    writeDish(rows, "d1", recipe);
    return true;
  });

  assert.deepEqual(await readDish("d1"), recipe);
  await Collection.read(({ orm }) => {
    const ingredients = orm.select().from(dish_ingredients).orderBy(dish_ingredients.position).all();
    const alternatives = orm.select().from(links).orderBy(links.ingredient_position, links.alternative_position).all();

    assert.deepEqual(ingredients.map(row => row.product_id), ["m2", "m1", "m2", "m1", "m3"]);
    assert.deepEqual(alternatives.map(row => [row.ingredient_position, row.alternative_position]),
      [[0, 3], [0, 4]]);
  });
  await assert.rejects(Collection.write("dishes", ({ orm }) =>
    orm.update(dish_ingredients).set({ amount_unit: "scoop" }).where(and(
      eq(dish_ingredients.dish_id, "d1"), eq(dish_ingredients.position, 3),
    )).run()), /CHECK constraint failed/);
  await assert.rejects(Collection.write("products", ({ orm }) =>
    orm.update(products).set({ type: "unknown" }).where(eq(products.id, "m1")).run()),
  /CHECK constraint failed/);
});
