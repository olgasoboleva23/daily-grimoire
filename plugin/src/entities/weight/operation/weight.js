// @ts-check
// Add today's measurement or replace its value under the existing ID.
import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/weight.js";
import { saveMeasurement } from "../model/repository/weight.js";

/** @param {string | number} typed */
export function logWeight(typed) {
  const result = contract.weight(typed);

  return result.valid ? saveMeasurement(todayYmd(), result.value) : say(result.problem);
}
