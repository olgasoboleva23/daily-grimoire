// The recorded dates and configured period shared by the dashboard cards.
import { Store } from "#/shared/lib/store.js";
import { settingsStore } from "#/shared/config/index.js";
import { cycles } from "../repository/cycle.js";

class CycleStore extends Store {
  constructor({ repository }) {
    super({
      state: { log: null },
      getters: { period: () => settingsStore.cycle.period },
    });
    repository.watchRows(rows => { this.state.log = rows; });
  }
}

const cycleStore = new CycleStore({ repository: cycles });

export const useCycleStore = () => cycleStore.state;
