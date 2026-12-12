// Food page view, data loader and changes that refresh it.
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import View, { loadFood } from "./ui/index.vue";

const foodCatalogStore = useFoodCatalogStore();

export default {
  view: View, load: loadFood,
  stores: [() => foodCatalogStore.history],
};
