// @ts-check
// Stored measurements and the positive measurement accepted by the weight card.
import { check, parse } from "#/shared/lib/check.js";
import { amount } from "#/shared/lib/format.js";
import * as schema from "./weight.yaml";

export class WeightContract {
  /** @param {unknown} json */
  static validateRecords = json => parse(schema.records, json);

  /** @param {unknown} typed */
  static measurement = typed => check(schema.weight,
    typeof typed === "string" || typeof typed === "number" ? amount(typed) : typed);
}
