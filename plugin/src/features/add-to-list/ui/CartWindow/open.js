// Open the cart with the current product archive state, even when a recipe was loaded earlier.
import { openWindow } from "#/shared/ui/Window/index.ts";
import { portionIngredients } from "#/entities/dish/index.js";
import { useProductCatalogStore } from "#/entities/product/index.js";
import CartWindow from "./index.vue";

export async function openCart(dish, ingredients = portionIngredients(dish.ingredients, 1)) {
  const records = useProductCatalogStore().products;
  const archived = new Set(Object.keys(records).filter(id => records[id].deleted).map(Number));

  return openWindow(CartWindow, { dish: { name: dish.name, ingredients }, archived });
}
