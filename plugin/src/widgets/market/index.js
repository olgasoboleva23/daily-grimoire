// The dashboard shopping list, with its add button and catalog watches.
import { marketStore } from "#/entities/product/index.js";
import CelestialMarket from "./ui/index.vue";
import CelestialMarketAdd from "./ui/CelestialMarketAdd.vue";
import { loadCelestialMarket } from "./model/store.js";

export { CelestialMarket, CelestialMarketAdd };

export const celestialMarket = {
  view: CelestialMarket, load: loadCelestialMarket, cardButton: CelestialMarketAdd,
  stores: [marketStore.version],
};
