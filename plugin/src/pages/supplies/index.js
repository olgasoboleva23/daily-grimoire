// Supplies page view, data loader and changes that refresh it.
import { marketStore } from "#/entities/product/index.js";
import { loadSupplies } from "./model/store/supplies.js";
import View from "./ui/index.vue";

export default {
  view: View, load: loadSupplies, stores: [marketStore.version],
};
