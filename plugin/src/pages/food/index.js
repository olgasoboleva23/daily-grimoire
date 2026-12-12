// Food page view, data loader and changes that refresh it.
import { foodCatalogStore } from "#/features/food-catalog/index.js";
import View, { loadFood } from "./ui/index.vue";

export default {
  view: View, load: loadFood,
  stores: [() => foodCatalogStore.history],
};
