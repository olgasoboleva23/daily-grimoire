// One medication course, its scheduled doses and recorded marks and notes.
import { eq } from "drizzle-orm";
import { DbModel } from "#/shared/db/dbModel.js";
import {
  medication_courses, course_medicines, course_marks, course_day_notes,
} from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";
import { lastDay } from "#/shared/lib/ranges.js";
import { CourseMedicine } from "./courseMedicine.js";

export class Course extends DbModel {
  static table = medication_courses;
  static scope = "courses";

  static find(id, transaction = undefined) {
    return this.read(orm => {
      const row = super.find(id, orm);

      if (!row) return null;
      const meds = orm.select().from(course_medicines).where(eq(course_medicines.course_id, id))
        .orderBy(course_medicines.position).all();

      return new Course({ ...row, meds }, row.id);
    }, transaction);
  }

  static readAll(orm) {
    const rows = super.readAll(orm);
    const courses = new Map(rows.map(row => [row.id,
      new Course({ ...row, meds: [], marks: {}, dayNotes: {} }, row.id)]));

    for (const row of orm.select().from(course_medicines).orderBy(course_medicines.position).all())
      courses.get(row.course_id).record.meds.push(row);
    for (const row of orm.select().from(course_marks).all()) {
      const history = courses.get(row.course_id).marks;
      (history[row.date] ??= {})[row.dose_key] = { id: row.id, mark: row.mark };
    }

    for (const row of orm.select().from(course_day_notes).all())
      courses.get(row.course_id).dayNotes[row.date] = { id: row.id, note: row.note };
    return [...courses.values()];
  }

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
