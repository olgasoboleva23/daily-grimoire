// Weight and body journals, with period days from the cycle log.
import { cycleStore } from "#/entities/cycle/index.js";
import { weightStore } from "#/entities/weight/index.js";
import { JOURNALS } from "#/shared/config/index.js";
import WeightCard from "./ui/index.vue";
import { loadWeight } from "./model/store.js";

export { WeightCard };

export const weight = {
  view: WeightCard, load: loadWeight, stores: [weightStore.log, cycleStore.log],
  watches: [`${JOURNALS}/`],
};
