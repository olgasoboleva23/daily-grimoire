// One medication course, its scheduled doses and recorded marks and notes.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { medication_courses } from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";
import { lastDay } from "#/shared/lib/ranges.js";
import { CourseMedicine } from "./courseMedicine.js";

export class Course extends RecordModel {
  static table = medication_courses;
  static scope = "courses";

  get meds() { return this.record.meds.map(m => new CourseMedicine(m, m.id)); }
  get start() { return this.record.start; }
  get archived() { return this.record.is_archived === true; }
  get marks() { return this.record.marks ?? {}; }
  get dayNotes() { return this.record.dayNotes ?? {}; }
  get name() { return this.meds.map(m => m.name).join(", "); }
  get days() { return this._days ??= Math.max(...this.meds.map(m => lastDay(m.ranges))); }

  isRunning(today) {
    return this.start <= today && today < addDays(this.start, this.days);
  }

  get columns() {
    const labels = CourseMedicine.labelsOf(this.record.meds);

    return this.meds.flatMap(m => {
      const { times, ranges } = m;

      return (times.length ? times : [""]).map(time => ({
        key: m.code + time, code: labels.get(m.code), time, name: m.name,
        ranges, days: lastDay(ranges),
      }));
    });
  }
}
