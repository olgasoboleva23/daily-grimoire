// Opening a dish's form (DishFormWindow): the recipes page's ＋ Dish and ✏️, a dish window's ✏️,
// the food page's + new dish and an eaten dish. An existing dish ({ id }) is read again from disk
// (so one changed meanwhile is not overwritten); a new one may bring its typed name ({ name }).
// Resolves the dish's id once saved, null closed or gone (the notice).
import { t as tr } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { useProductCatalogStore } from "#/entities/product/index.js";
import { DishOperations } from "#/entities/dish/index.js";
import DishFormWindow from "./index.vue";

const settingsStore = useSettingsStore();

export async function openDishForm(dish = null) {
  const id = dish?.id ?? null;
  const current = id ? await DishOperations.find(id) : dish;

  if (id && !current) {
    say(tr("planning.recipes.dishGone"));
    return null;
  }

  const { foods } = useProductCatalogStore();
  const products = new Map(foods.map(p => [p.id, p.name]));
  const types = settingsStore.dishTypes.map(t => ({ label: t.name, value: t.key }));

  return openWindow(DishFormWindow, {
    id, dish: current ?? {}, before: current ?? null, products, types,
  });
}
