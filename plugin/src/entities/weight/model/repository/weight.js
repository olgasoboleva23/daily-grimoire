// The weight records in file order.
import { WEIGHT_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";
import { validateRecords } from "../../contract/weight.js";

class WeightRepository extends Collection {
  entriesFrom(json) {
    if (json === null) return null;
    validateRecords(json);
    return Object.values(json);
  }
}

export const weights = new WeightRepository(WEIGHT_JSON);
