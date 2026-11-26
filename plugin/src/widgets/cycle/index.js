// Dashboard cycle widget: its view and the changes that reload it.
import { cycleStore } from "#/entities/cycle/index.js";
import CycleWidget from "./ui/CycleWidget.vue";
import { loadCycle } from "./model/store.js";

export const cycleWidget = {
  view: CycleWidget, load: loadCycle, stores: [cycleStore.log],
};
