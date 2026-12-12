// Medicines are ordered within each course. A historical dose key survives medicine edits.
import { and, eq } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { Records } from "#/shared/db/records.js";
import {
  medication_courses as courseTable, course_medicines as medicines,
  course_marks as marks, course_day_notes as dayNotes,
} from "#/shared/db/tables.js";
import { Course } from "../course.js";

class Courses extends Records {
  decode({ start, notes, is_archived }) {
    return {
      start, meds: [], ...(notes !== null && { notes }),
      ...(is_archived !== null && { archived: Boolean(is_archived) }),
    };
  }

  schedules(orm, id) {
    const records = super.read(orm, id);
    const rows = orm.select().from(medicines)
      .where(id === undefined ? undefined : eq(medicines.course_id, id))
      .orderBy(medicines.course_id, medicines.position).all();

    for (const { course_id, name, code, dose, times, meal, ranges } of rows) {
      records[course_id].meds.push({
        name, ...(code !== null && { code }), ...(dose !== null && { dose }),
        ...(times !== null && { times }), ...(meal !== null && { meal }),
        ...(ranges !== null && { ranges }),
      });
    }

    return records;
  }

  read(orm, id) {
    const records = this.schedules(orm, id);
    const rows = table => orm.select().from(table)
      .where(id === undefined ? undefined : eq(table.course_id, id)).all();

    for (const record of Object.values(records)) Object.assign(record, { marks: {}, dayNotes: {} });
    for (const { course_id, date, dose_key, mark } of rows(marks))
      (records[course_id].marks[date] ??= {})[dose_key] = mark;
    for (const { course_id, date, note } of rows(dayNotes))
      records[course_id].dayNotes[date] = note;
    return records;
  }

  withSchedule(id, change) {
    return Collection.write(this.scope, ({ orm }) => change(orm, this.schedules(orm, id)[id]));
  }

  writeMedicines(orm, id, meds) {
    orm.delete(medicines).where(eq(medicines.course_id, id)).run();
    meds.forEach(({ name, code, dose, meal, times, ranges }, position) => {
      orm.insert(medicines).values({
        course_id: id, position, name, code, dose, meal,
        times, ranges,
      }).run();
    });
  }

  saveSchedule(orm, id, record) {
    const { start, notes, meds } = record;

    orm.update(courseTable).set({ start, notes }).where(eq(courseTable.id, id)).run();
    this.writeMedicines(orm, id, meds);
    return true;
  }

  setArchived(id, archived) {
    return Collection.write(this.scope, ({ orm }) => Boolean(orm.update(courseTable)
      .set({ is_archived: Number(archived) }).where(eq(courseTable.id, id))
      .returning({ id: courseTable.id }).get()));
  }

  saveMark(orm, id, { date, key, mark }) {
    if (mark === "☐") {
      orm.delete(marks).where(and(
        eq(marks.course_id, id), eq(marks.date, date), eq(marks.dose_key, key),
      )).run();
    } else {
      orm.insert(marks).values({ course_id: id, date, dose_key: key, mark })
        .onConflictDoUpdate({ target: [marks.course_id, marks.date, marks.dose_key],
          set: { mark } }).run();
    }

    return true;
  }

  saveDayNote(orm, id, { date, text: note }) {
    if (note) {
      orm.insert(dayNotes).values({ course_id: id, date, note })
        .onConflictDoUpdate({ target: [dayNotes.course_id, dayNotes.date], set: { note } }).run();
    } else {
      orm.delete(dayNotes).where(and(eq(dayNotes.course_id, id), eq(dayNotes.date, date))).run();
    }

    return true;
  }

  // Create/import a whole course. Editors use the scoped writes above.
  save(orm, id, { start, notes, archived, meds, marks: history, dayNotes: notesByDay }) {
    const fields = { start, notes: notes ?? null,
      is_archived: archived == null ? null : Number(archived) };

    const row = orm.insert(courseTable).values({ id, ...fields })
      .onConflictDoUpdate({ target: courseTable.id, set: fields })
      .returning({ id: courseTable.id }).get();
    id = row.id;
    this.writeMedicines(orm, id, meds);
    orm.delete(marks).where(eq(marks.course_id, id)).run();
    for (const [date, day] of Object.entries(history ?? {})) {
      for (const [dose_key, mark] of Object.entries(day))
        orm.insert(marks).values({ course_id: id, date, dose_key, mark }).run();
    }

    orm.delete(dayNotes).where(eq(dayNotes.course_id, id)).run();
    for (const [date, note] of Object.entries(notesByDay ?? {}))
      orm.insert(dayNotes).values({ course_id: id, date, note }).run();
    return id;
  }

  add = record => Collection.write(this.scope, ({ orm }) => this.save(orm, undefined, record));
}

export const courses = new Courses(courseTable, "courses");

export async function readCourses() {
  const entries = Object.entries(await courses.all());

  return Object.fromEntries(entries.map(([id, record]) => [id, new Course(record, Number(id))]));
}

export const readCourse = courses.get;
