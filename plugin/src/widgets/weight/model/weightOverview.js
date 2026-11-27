// Data for the weight card. Weight: a line chart of the last 30
// days, the last value, the change vs a week ago; the free journals (a note each in JOURNALS: its
// name the file's, its `reasons` and `lag` its properties): a level 0–3 and today's reasons, bars
// for 30 days (the reasons in the tooltip) over the cycle's period days.
import { addDays } from "#/shared/lib/dates.js";
import { WeightLog } from "#/entities/weight/index.js";
import { CycleLog } from "#/entities/cycle/index.js";
import { weightChart, logChart } from "../lib/weightChart.js";

const DAYS = 30;

export class WeightOverview {
  constructor(records, journals, cycle, today) {
    const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - DAYS + 1));
    this.weight = { missing: true };

    if (records !== null) {
      const { entries, last, weekChange: delta } = new WeightLog(records);
      const byDay = new Map(entries.map(w => [w.date, w.kg]));
      this.weight = {
        missing: false, last, history: entries.map(w => ({ date: w.date, value: `${w.kg} kg` })),
        change: delta === null ? null : `${delta > 0 ? "+" : ""}${delta}`,   // vs a week ago
        chart: weightChart(days, days.map(d => byDay.get(d) ?? null)),
      };
    }

    const period = new CycleLog(cycle ?? []).periodDays(days);
    this.logs = journals.map(({ entries, ...j }) => ({
      ...j, day: today, now: entries.get(today) ?? null,   // today's entry
      chart: logChart(days, days.map(d => entries.get(d) ?? null), period),
    }));
  }
}
