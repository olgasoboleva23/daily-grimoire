// Add today's measurement or replace its value under the existing ID.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/weight.js";
import { weights } from "../model/repository/weight.js";

class WeightOperations extends RecordOperations {
  logWeight = typed => {
    const result = contract.weight(typed);

    if (!result.valid) return say(result.problem);
    const date = todayYmd();

    return this.repository.edit(all => {
      const id = Object.keys(all).find(key => all[key].date === date)
        ?? nextId("w", Object.keys(all));

      return { ...all, [id]: { ...all[id], date, kg: result.value } };
    });
  };
}

export const { logWeight } = new WeightOperations(weights);
