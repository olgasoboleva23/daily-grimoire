// The weight records shared by the dashboard and its other readers.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { weights } from "../repository/weight.js";

class WeightStore extends Store {
  constructor(repository) {
    super({ state: { entries: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => { this.state.entries = repository.entriesFrom(json); },
    });
  }
}

const weightStore = new WeightStore(weights);

export const useWeightStore = () => weightStore.state;
