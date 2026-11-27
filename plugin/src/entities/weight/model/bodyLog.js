// A body log: "- YYYY-MM-DD 2 reason, reason" lines, a level 0–3 and the reasons picked that day
import { RecordModel } from "#/shared/lib/recordModel.js";
// (tested by tests/entities.test.mjs).
import { ENTRY } from "../contract/journal.js";

export class BodyLog extends RecordModel {
  get text() { return this.record; }
  // { date, level, reasons } by date
  get entries() {
    return this.text.split("\n").map(l => l.trim().match(ENTRY)).filter(Boolean)
      .map(m => ({
        date: m[1], level: Number(m[2]),
        reasons: m[3] ? m[3].split(",").map(r => r.trim()).filter(Boolean) : [],
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
}
