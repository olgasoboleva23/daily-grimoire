// The dashboard charts cover 30 days. The journal editor follows the selected day.
import { addDays } from "#/shared/lib/dates.js";
import { WeightLog } from "#/entities/weight/index.js";
import { CycleLog } from "#/entities/cycle/index.js";
import { weightChart, logChart } from "../lib/weightChart.js";

const DAYS = 30;

export class WeightOverview {
  /**
   * @param {ConstructorParameters<typeof WeightLog>[0]} records
   * @param {Awaited<ReturnType<typeof import("#/entities/weight/index.js").readJournals>>} journals
   * @param {ConstructorParameters<typeof CycleLog>[0] | null} cycle
   * @param {string} today
   * @param {string} day
   */
  constructor(records, journals, cycle, today, day) {
    const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - DAYS + 1));

    const { entries, last, weekChange: delta } = new WeightLog(records);
    const byDay = new Map(entries.map(w => [w.date, w.kg]));
    this.weight = {
      last, change: delta === null ? null : `${delta > 0 ? "+" : ""}${delta}`,
      chart: weightChart(days, days.map(d => byDay.get(d) ?? null)),
    };

    const period = new CycleLog(cycle ?? []).periodDays(days);
    this.logs = journals.map(({ entries, ...j }) => ({
      ...j, day, now: entries.get(day) ?? null,
      chart: logChart(days, days.map(d => entries.get(d) ?? null), period),
    }));
  }
}
