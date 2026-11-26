// Goals.md items and how a week of them went; today's reminders (tested by
// tests/entities.test.mjs).
import { Record } from "#/shared/lib/record.js";
import { weekday } from "#/shared/lib/dates.js";

import * as contract from "../contract/goal.js";

// A goal of Goals.md (Shop.md format: "name:: …" plus continuation lines): its name, key (the
// tasks whose record's goal it is count), planned weekdays (days, ISO 1–7) or a number per week,
// the minimum version, a plan and a reminder time.
export class Goal extends Record {
  static parse(text) {
    const result = contract.goal(text);

    return result.valid ? new Goal(result.value, result.value.key) : null;
  }
  get name() { return this.record.name; }
  get key() { return this.record.key; }
  get days() { return this.record.days; }
  get perWeek() { return this.record.perWeek; }
  get min() { return this.record.min; }
  get plan() { return this.record.plan; }
  get remind() { return this.record.remind; }
  get weeklyTarget() { return this.days?.length ?? this.perWeek ?? 0; }
  // how many days of `week` have a done task (doneDates: their completion dates)
  doneIn(doneDates, week) { return new Set(doneDates.filter(d => week.includes(d))).size; }
  // done | missed (a planned day gone by) | planned | none
  statusOn(date, doneSet, today) {
    if (doneSet.has(date)) return "done";
    if (this.days?.includes(weekday(date))) return date < today ? "missed" : "planned";
    return "none";
  }
}
