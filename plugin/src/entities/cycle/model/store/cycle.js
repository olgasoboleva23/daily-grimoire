// The recorded dates and configured period shared by the dashboard cards.
import { Store } from "#/shared/lib/store.js";
import { settingsStore } from "#/shared/config/index.js";
import { CycleBoundary } from "../cycleBoundary.js";

class CycleStore extends Store {
  constructor() {
    super({
      state: { log: null },
      getters: { period: () => settingsStore.cycle.period },
    });
  }

  watch() {
    CycleBoundary.watch(rows => { this.state.log = rows; });
  }
}

const cycleStore = new CycleStore();
cycleStore.watch();

export const useCycleStore = () => cycleStore.state;
