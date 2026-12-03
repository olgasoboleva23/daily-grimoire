// @ts-check
// The weight records shared by the dashboard and its other readers.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { weights } from "../repository/weight.js";

/** @typedef {import("../../contract/weight.generated.js").Measurement} Measurement */

/** @extends {Store<{ entries: Measurement[] | null }>} */
class WeightStore extends Store {
  /** @param {typeof weights} repository */
  constructor(repository) {
    super({ state: { entries: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: (/** @type {unknown} */ json) => {
        this.state.entries = repository.entriesFrom(json);
      },
    });
  }
}

const weightStore = new WeightStore(weights);

export const useWeightStore = () => weightStore.state;
