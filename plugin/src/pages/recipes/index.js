// Recipes page view, data loader and changes that refresh it.
import { foodCatalogStore } from "#/features/food-catalog/index.js";
import View from "./ui/index.vue";

export default {
  view: View, load: () => foodCatalogStore.recipes, stores: [() => foodCatalogStore.recipes],
  watchesNote: (data, path) => data?.dishes.some(dish => dish.link === path),
};

export { readState } from "./lib/state.js";
