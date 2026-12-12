import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { loadFood } from "./Diary.vue";

const catalog = useFoodCatalogStore();

export const diary = {
  load: loadFood, stores: [() => catalog.history],
};

export const recipes = {
  load: () => catalog.recipes, stores: [() => catalog.recipes],
  watchesNote: (data, path) => data?.dishes.some(dish => dish.link === path),
};
