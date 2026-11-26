// Measurements in date order and the latest recorded weight.
export class WeightLog {
  constructor(records) {
    this.entries = [...records].sort((a, b) => a.date.localeCompare(b.date));
  }

  get last() { return this.entries.at(-1) ?? null; }
}
