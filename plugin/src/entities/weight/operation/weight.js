// @ts-check
// Add today's measurement or replace its value under the existing ID.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import { todayYmd } from "#/shared/lib/dates.js";
import * as contract from "../contract/weight.js";
import { weights } from "../model/repository/weight.js";

/** @extends {RecordOperations<typeof weights>} */
class WeightOperations extends RecordOperations {
  /** @param {string | number} typed */
  logWeight = typed => this.apply(contract.weight(typed), kg => {
    const date = todayYmd();

    return this.repository.edit(all => {
      const id = Object.keys(all).find(key => all[key].date === date)
        ?? nextId("w", Object.keys(all));

      return { ...all, [id]: { ...all[id], date, kg } };
    });
  });
}

export const { logWeight } = new WeightOperations(weights);
