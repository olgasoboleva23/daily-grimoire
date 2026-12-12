import assert from "node:assert/strict";
import { test } from "node:test";
import { readDish, writeDish } from "#/entities/dish/index.js";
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
    rows.insert("products", { id: "m1", name: "Salt", type: "food", is_archived: 1 });
    rows.insert("products", { id: "m2", name: "Pepper", type: "food" });
    rows.insert("products", { id: "m3", name: "Paprika", type: "food" });
    writeDish(rows, "d1", recipe);
    return true;
  });

  assert.deepEqual(await readDish("d1"), recipe);
  await Collection.read(({ select }) => {
    const ingredients = select("dish_ingredients", { orderBy: ["position"] });
    const alternatives = select("dish_ingredient_alternatives", {
      orderBy: ["ingredient_position", "alternative_position"],
    });

    assert.deepEqual(ingredients.map(row => row.product_id), ["m2", "m1", "m2", "m1", "m3"]);
    assert.deepEqual(alternatives.map(row => [row.ingredient_position, row.alternative_position]),
      [[0, 3], [0, 4]]);
  });
  await assert.rejects(Collection.write("dishes", ({ update }) => update("dish_ingredients", {
    amount_unit: "scoop",
  }, { dish_id: "d1", position: 3 })), /CHECK constraint failed/);
  await assert.rejects(Collection.write("products", ({ update }) => update("products", {
    type: "unknown",
  }, { id: "m1" })), /CHECK constraint failed/);
});
