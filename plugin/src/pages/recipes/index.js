// Recipes page view, data loader and changes that refresh it.
import { settingsStore } from "#/shared/config/index.js";
import { foodSettingsRevision } from "#/entities/food-log/index.js";
import { dishRevision } from "#/entities/dish/index.js";
import { productCatalogRevision } from "#/entities/product/index.js";
import { readRecipes } from "#/features/food-catalog/index.js";
import View from "./ui/index.vue";

export default {
  view: View, load: readRecipes,
  stores: [
    () => settingsStore.dishTypes, foodSettingsRevision, dishRevision, productCatalogRevision,
  ],
  watchesNote: (data, path) => data?.dishes.some(dish => dish.link === path),
};

export { readState } from "./lib/state.js";
