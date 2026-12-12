// Medicines are ordered within each course. A historical dose key survives medicine edits.
import { and, eq } from "drizzle-orm";
import { Records } from "#/shared/db/records.js";
import {
  medication_courses as courseTable, course_medicines as medicines,
  course_marks as marks, course_day_notes as dayNotes,
} from "#/shared/db/tables.js";
import { Course } from "../course.js";

class Courses extends Records {
  decode({ start, notes, is_archived }) {
    return {
      start, meds: [], ...(notes !== null && { notes }), marks: {}, dayNotes: {},
      ...(is_archived !== null && { archived: Boolean(is_archived) }),
    };
  }

  read(orm, id) {
    const records = super.read(orm, id);
    const rows = table => orm.select().from(table)
      .where(id === undefined ? undefined : eq(table.course_id, id));

    for (const { course_id, name, code, dose, times, meal, ranges } of
      rows(medicines).orderBy(medicines.course_id, medicines.position).all()) {
      records[course_id].meds.push({
        name, ...(code !== null && { code }), ...(dose !== null && { dose }),
        ...(times !== null && { times: JSON.parse(times) }), ...(meal !== null && { meal }),
        ...(ranges !== null && { ranges: JSON.parse(ranges) }),
      });
    }

    for (const { course_id, date, dose_key, mark } of rows(marks).all())
      (records[course_id].marks[date] ??= {})[dose_key] = mark;
    for (const { course_id, date, note } of rows(dayNotes).all())
      records[course_id].dayNotes[date] = note;
    return records;
  }

  changedDates(current, saved) {
    if (current === saved) return [];
    return Object.keys({ ...saved, ...current }).filter(date => current?.[date] !== saved?.[date]);
  }

  save(orm, id, record, previous = {}) {
    const { start, notes, archived } = record;

    if (!previous.start || start !== previous.start || notes !== previous.notes ||
      archived !== previous.archived) {
      const fields = { start, notes: notes ?? null,
        is_archived: archived == null ? null : Number(archived) };
      orm.insert(courseTable).values({ id, ...fields })
        .onConflictDoUpdate({ target: courseTable.id, set: fields }).run();
    }

    if (previous.meds !== record.meds) {
      orm.delete(medicines).where(eq(medicines.course_id, id)).run();
      record.meds.forEach(({ name, code, dose, meal, times, ranges }, position) => {
        orm.insert(medicines).values({
          course_id: id, position, name, code, dose, meal,
          times: JSON.stringify(times), ranges: JSON.stringify(ranges),
        }).run();
      });
    }

    for (const date of this.changedDates(record.marks, previous.marks)) {
      orm.delete(marks).where(and(eq(marks.course_id, id), eq(marks.date, date))).run();
      for (const [dose_key, mark] of Object.entries(record.marks?.[date] ?? {}))
        orm.insert(marks).values({ course_id: id, date, dose_key, mark }).run();
    }

    for (const date of this.changedDates(record.dayNotes, previous.dayNotes)) {
      const note = record.dayNotes?.[date];

      if (note === undefined)
        orm.delete(dayNotes).where(and(eq(dayNotes.course_id, id), eq(dayNotes.date, date))).run();
      else orm.insert(dayNotes).values({ course_id: id, date, note })
        .onConflictDoUpdate({ target: [dayNotes.course_id, dayNotes.date], set: { note } }).run();
    }
  }
}

export const courses = new Courses(courseTable, "courses");

export async function readCourses() {
  const entries = Object.entries(await courses.all());

  return Object.fromEntries(entries.map(([id, record]) => [id, new Course(record, id)]));
}

export const readCourse = courses.get;
