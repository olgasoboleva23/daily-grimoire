// Food page view, data loader and changes that refresh it.
import { COURSES, FOOD_DATA } from "#/shared/config/index.js";
import { dishRevision } from "#/entities/dish/index.js";
import { productCatalogRevision } from "#/entities/product/index.js";
import View, { loadFood } from "./ui/index.vue";

export default {
  view: View, load: loadFood,
  watches: [FOOD_DATA, COURSES],
  stores: [dishRevision, productCatalogRevision],
};
