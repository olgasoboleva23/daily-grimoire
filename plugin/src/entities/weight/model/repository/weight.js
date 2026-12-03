// @ts-check
// The weight records in file order.
import { WEIGHT_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";
import { validateRecords } from "../../contract/weight.js";

/** @extends {Collection<import("../../contract/weight.generated.js").Measurement>} */
class WeightRepository extends Collection {
  /** @param {unknown} json */
  entriesFrom(json) {
    if (json === null) return null;
    return Object.values(validateRecords(json));
  }
}

export const weights = new WeightRepository(WEIGHT_JSON);
