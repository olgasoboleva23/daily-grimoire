// @ts-check
import { and, eq } from "drizzle-orm";
import { weight_measurements as weights } from "#/shared/db/tables.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/weight.js";
import { Measurement } from "../model/measurement.js";

/** @param {string | number} typed @param {number} [id] */
export function logWeight(typed, id) {
  const result = contract.weight(typed);

  if (!result.valid) return say(result.problem);
  const date = todayYmd(), kg = result.value;

  return Measurement.transaction(() => {
    // Imported history can have duplicates. Today's input edits the first measurement on that day.
    const existing = id ?? Measurement.select({ id: weights.id }).from(weights)
      .where(eq(weights.date, date)).orderBy(weights.id).limit(1).get()?.id;

    if (existing != null) return Boolean(Measurement.updateTable(weights).set({ kg })
      .where(and(eq(weights.id, existing), eq(weights.date, date))).returning().get());
    Measurement.insert(weights).values({ date, kg }).run();
    return true;
  });
}
