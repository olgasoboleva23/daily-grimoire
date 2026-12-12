// Opening a dish's form (DishFormWindow): the recipes page's ＋ Dish and ✏️, a dish window's ✏️,
// the food page's + new dish and an eaten dish. An existing dish ({ id }) is read again from disk
// (so one changed meanwhile is not overwritten); a new one may bring its typed name ({ name }).
// Resolves the dish's id once saved, null closed or gone (the notice).
import { say } from "#/shared/ui/notice.js";
import { settingsStore } from "#/shared/config/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { Product, useProductCatalogStore } from "#/entities/product/index.js";
import { Dish } from "#/entities/dish/index.js";
import DishFormWindow from "./index.vue";

export async function openDishForm(dish = null) {
  const id = dish?.id ?? null;
  const current = id ? await Dish.find(id) : dish;

  if (id && !current) {
    say("that dish is gone");
    return null;
  }

  const foods = Product.foods(useProductCatalogStore().products);
  const products = new Map(foods.map(p => [p.id, p.name]));
  const types = settingsStore.dishTypes.map(t => ({ label: t.name, value: t.key }));

  return openWindow(DishFormWindow, {
    id, dish: current ?? {}, before: current ?? null, products, types,
  });
}
