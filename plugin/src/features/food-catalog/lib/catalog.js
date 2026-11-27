// Catalog data shared by Recipes, the dish viewer and the food journal.
import { settingsStore } from "#/shared/config/index.js";
import { foodProducts } from "#/entities/product/index.js";
import { readFoodSettings } from "#/entities/food-log/index.js";
import { Dish, readDishes } from "#/entities/dish/index.js";

export async function readFoodCatalog(options = {}) {
  const [items, dishes, food] = await Promise.all([
    foodProducts(options), readDishes(options), readFoodSettings(),
  ]);

  return {
    items: items.map(p => ({ ...p, type: "food" })),
    dishes, marks: food.marks, taskId: food.task ?? null,
  };
}

export async function readRecipes() {
  const data = await readFoodCatalog();

  const types = new Set(settingsStore.dishTypes.map(t => t.key));
  const dishes = Dish.list(data).map(dish => ({
    ...dish.record, id: dish.id,
    ingredients: dish.ingredients, marks: dish.marks, missing: dish.missing,
    type: types.has(dish.type) ? dish.type : "",
  }));

  return { items: data.items, marks: data.marks, dishes };
}
