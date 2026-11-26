// Shop page view, data loader and changes that refresh it.
import { shopStore } from "#/entities/shop/index.js";
import { taskStore } from "#/entities/task/index.js";
import { loadShop } from "./model/store/shop.js";
import View from "./ui/index.vue";

export default {
  view: View, load: loadShop, bodyClass: "ui-shop",
  stores: [taskStore.version, shopStore.version],
};
