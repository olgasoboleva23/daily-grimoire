// One goal, its weekly target and the status of each planned day.
import { Record } from "#/shared/lib/record.js";
import { weekday } from "#/shared/lib/dates.js";

export class Goal extends Record {
  get name() { return this.record.name; }
  get key() { return this.id; }
  get days() { return this.record.days; }
  get perWeek() { return this.days?.length ? null : this.record.perWeek ?? null; }
  get min() { return this.record.min; }
  get plan() { return this.record.plan; }
  get remind() { return this.record.remind ?? "18:00"; }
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
