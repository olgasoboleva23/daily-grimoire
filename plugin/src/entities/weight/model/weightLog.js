// @ts-check
// Measurements in date order, the latest weight and its change since a week earlier.
import { addDays } from "#/shared/lib/dates.js";

export class WeightLog {
  /** @param {import("../contract/weight.generated.js").Measurement[]} records */
  constructor(records) {
    this.entries = [...records].sort((a, b) => a.date.localeCompare(b.date));
  }

  get last() { return this.entries.at(-1) ?? null; }

  get weekChange() {
    const last = this.last;

    if (!last) return null;
    const cutoff = addDays(last.date, -7);

    for (let i = this.entries.length - 2; i >= 0; i--) {
      const entry = this.entries[i];

      if (entry.date <= cutoff) return +(last.kg - entry.kg).toFixed(1);
    }

    return null;
  }
}
