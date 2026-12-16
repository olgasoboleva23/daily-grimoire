// One medication course, its scheduled doses and recorded marks and notes.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { medication_courses } from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";
import { lastDay } from "#/shared/lib/ranges.js";
import { CourseMedicine, TIME_KEYS, WHEN } from "./courseMedicine.js";

export class Course extends RecordModel {
  static table = medication_courses;
  static scope = "courses";

  get meds() { return this.record.meds.map(m => new CourseMedicine(m, m.id)); }
  get start() { return this.record.start; }
  get archived() { return this.record.is_archived === true; }
  get doses() { return this.record.doses ?? []; }
  get dayNotes() { return this.record.dayNotes ?? {}; }
  get name() { return this.meds.map(m => m.name).join(", "); }
  get days() { return this._days ??= Math.max(...this.meds.map(m => lastDay(m.ranges))); }

  isRunning(today) {
    return this.start <= today && today < addDays(this.start, this.days);
  }

  get columns() {
    const medicines = [...this.record.meds, ...(this.record.archivedMeds ?? [])];
    const labels = CourseMedicine.codesOf(medicines);
    const times = new Map();

    for (const { medicine_id, daytime } of this.doses) {
      if (!times.has(medicine_id)) times.set(medicine_id, new Set());
      times.get(medicine_id).add(daytime);
    }

    return medicines.flatMap((row, index) => {
      const slots = times.get(row.id);
      const { name } = new CourseMedicine(row, row.id);

      return [...TIME_KEYS, "any"].filter(time => slots?.has(time)).map(daytime => ({
        medicineId: row.id, daytime, code: labels[index], time: WHEN[daytime]?.[0] ?? "", name,
      }));
    });
  }
}
