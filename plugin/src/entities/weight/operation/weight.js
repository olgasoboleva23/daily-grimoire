// @ts-check
import { t } from "#/shared/i18n/index.js";
import { eq } from "drizzle-orm";
import { weight_measurements as weights } from "#/shared/db/tables.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import { WeightContract } from "../contract/weight.js";
import { Measurement } from "../model/measurement.js";

class WeightOperations {
  /** @param {string | number} typed @param {number} [id] @param {string} [date] */
  static logWeight(typed, id, date = todayYmd()) {
    const result = WeightContract.measurement(typed);

    if (!result.valid) return say(result.problem);
    const kg = result.value;

    return Measurement.transaction(() => {
      // For imported duplicates, edit the first measurement on that day.
      const existing = id ?? Measurement.select({ id: weights.id })
        .where(eq(weights.date, date)).orderBy(weights.id).limit(1).get()?.id;

      if (existing != null) return Measurement.update(existing, { kg }, eq(weights.date, date))
        || say(t("widgets.weight.changed"));
      Measurement.insert().values({ date, kg }).run();
      return true;
    });
  }
}

export const { logWeight } = WeightOperations;
