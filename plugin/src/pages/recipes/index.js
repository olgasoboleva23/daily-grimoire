// Recipes page view, data loader and changes that refresh it.
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import View from "./ui/index.vue";

const foodCatalogStore = useFoodCatalogStore();

export default {
  view: View, load: () => foodCatalogStore.recipes, stores: [() => foodCatalogStore.recipes],
  watchesNote: (data, path) => data?.dishes.some(dish => dish.link === path),
};

export { readState } from "./lib/state.js";
