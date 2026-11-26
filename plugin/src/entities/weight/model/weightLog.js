// The weight log: "- YYYY-MM-DD 70.5" lines in Weight.md, comma decimals accepted (tested by
import { Record } from "#/shared/lib/record.js";
// tests/entities.test.mjs).
import { amount } from "#/shared/lib/format.js";

import { WEIGHT_LINE } from "../contract/weight.js";

export class WeightLog extends Record {
  get text() { return this.record; }
  // { date, kg } by date
  get entries() {
    return this.text.split("\n").map(l => l.trim().match(WEIGHT_LINE)).filter(Boolean)
      .map(m => ({ date: m[1], kg: amount(m[2]) })).sort((a, b) => a.date.localeCompare(b.date));
  }
  get last() { return this.entries.at(-1) ?? null; }
}
