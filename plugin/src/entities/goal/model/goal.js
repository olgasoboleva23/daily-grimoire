// One stored goal with its weekly target and reminder time.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class Goal extends RecordModel {
  static fromRecords(records) {
    return Object.entries(records ?? {}).map(([key, record]) => new Goal(record, key));
  }

  get name() { return this.record.name; }
  get key() { return this.id; }
  get days() { return this.record.days; }
  get perWeek() { return this.days?.length ? null : this.record.perWeek ?? null; }
  get min() { return this.record.min; }
  get plan() { return this.record.plan; }
  get remind() { return this.record.remind ?? "18:00"; }
  get weeklyTarget() { return this.days?.length ?? this.perWeek ?? 0; }
}
