// Read cycle.json as a journal in file order. Writes keep records keyed by ID.
import { CYCLE_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";
import * as contract from "../../contract/cycle.js";

class CycleRepository extends Collection {
  logFrom(json) {
    if (json === null) return null;
    contract.validateRecords(json);
    return Object.values(json);
  }
}

export const cycles = new CycleRepository(CYCLE_JSON);
