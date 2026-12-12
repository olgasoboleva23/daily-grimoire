// Food page view, data loader and changes that refresh it.
import { foodSettingsRevision } from "#/entities/food-log/index.js";
import { dishRevision } from "#/entities/dish/index.js";
import { productCatalogRevision } from "#/entities/product/index.js";
import View, { loadFood } from "./ui/index.vue";

export default {
  view: View, load: loadFood,
  stores: [foodSettingsRevision, dishRevision, productCatalogRevision],
};
