// A course editor owns its schedule. Dose marks and daily notes each change their own row.
import { and, eq, inArray, sql } from "drizzle-orm";
import isEqual from "lodash/isEqual.js";
import { say } from "#/shared/ui/notice.js";
import { todayYmd } from "#/shared/lib/dates.js";
import {
  medication_courses, course_medicines, course_marks, course_day_notes,
} from "#/shared/db/tables.js";
import * as contract from "../contract/course.js";
import { Course } from "../model/course.js";

const gone = "that course is gone";

export function findCourseWithSchedule(id, transaction = undefined) {
  return Course.read(orm => {
    const row = Course.find(id, orm);

    if (!row) return null;
    const meds = orm.select().from(course_medicines).where(eq(course_medicines.course_id, id))
      .orderBy(course_medicines.position).all();

    return new Course({ ...row, meds }, row.id);
  }, transaction);
}

export function readCoursesWithHistory(orm) {
  const courses = new Map(Course.readAll(orm).map(row =>
    [row.id, { ...row, meds: [], marks: {}, dayNotes: {} }]));

  for (const row of orm.select().from(course_medicines).orderBy(course_medicines.position).all())
    courses.get(row.course_id).meds.push(row);
  for (const row of orm.select().from(course_marks).all()) {
    const history = courses.get(row.course_id).marks;
    (history[row.date] ??= {})[row.dose_key] = { id: row.id, mark: row.mark };
  }

  for (const row of orm.select().from(course_day_notes).all())
    courses.get(row.course_id).dayNotes[row.date] = { id: row.id, note: row.note };
  return [...courses.values()].map(row => new Course(row, row.id));
}

export function createCourse(values) {
  const result = contract.course(values);

  if (!result.valid) return say(result.problem);
  const { start, meds, notes } = contract.courseOf(result.value, todayYmd());

  return Course.transaction(transaction => {
    const { id } = transaction.insert(medication_courses).values({ start, notes })
      .returning({ id: medication_courses.id }).get();

    for (const [position, { id: _id, ...medicine }] of meds.entries())
      transaction.insert(course_medicines).values({ ...medicine, course_id: id, position }).run();
    return id;
  });
}

export async function saveCourse(id, values, before) {
  let status = "gone";
  const saved = await Course.transaction(transaction => {
    const course = findCourseWithSchedule(id, transaction);

    if (!course) return say(gone);
    if (!isEqual(contract.formValues(course.record), before)) {
      status = "changed";
      return say("the course changed meanwhile: open its window again");
    }

    status = null;
    const result = contract.course(values);

    if (!result.valid) return say(result.problem);
    const { start, meds, notes } = contract.edited(course.record, result.value);
    const existing = new Map(course.record.meds.map(row => [row.id, row]));
    const kept = meds.flatMap(m => m.id == null ? [] : [m.id]);

    if (kept.some(key => !existing.has(key)) || new Set(kept).size !== kept.length)
      return say("that medicine is no longer in the course");
    const removed = [...existing.keys()].filter(key => !kept.includes(key));
    const moved = meds.filter((m, i) => m.id != null && existing.get(m.id).position !== i);

    if (removed.length)
      transaction.delete(course_medicines).where(inArray(course_medicines.id, removed)).run();
    // Free their old positions before assigning the final order (including a swap).
    if (moved.length) transaction.update(course_medicines)
      .set({ position: sql`-1 - ${course_medicines.position}` })
      .where(inArray(course_medicines.id, moved.map(m => m.id))).run();
    for (const [position, { id: key, ...medicine }] of meds.entries()) {
      const fields = { ...medicine, position, course_id: id };

      if (key == null) transaction.insert(course_medicines).values(fields).run();
      else if (!isEqual(existing.get(key), { id: key, ...fields }))
        transaction.update(course_medicines).set(fields).where(eq(course_medicines.id, key)).run();
    }

    transaction.update(medication_courses).set({ start, notes })
      .where(eq(medication_courses.id, id)).run();
    return true;
  });

  return saved ? "saved" : status;
}

export function setCourseArchived(id, archived) {
  return Course.transaction(transaction => {
    const row = transaction.update(medication_courses).set({ is_archived: archived })
      .where(eq(medication_courses.id, id)).returning({ id: medication_courses.id }).get();

    return Boolean(row) || say(gone);
  });
}

export async function markDose(courseId, date, key, mark, previous = { id: null, mark: "☐" }) {
  let unchanged;
  const saved = await Course.transaction(transaction => {
    const course = findCourseWithSchedule(courseId, transaction);

    if (!course) return say(gone);
    const result = contract.mark(course, { date, key, mark });

    if (!result.valid) return say(result.problem);
    const columns = { id: course_marks.id, mark: course_marks.mark };
    const empty = { id: null, mark: "☐" };

    if (previous.id == null) {
      if (mark !== "☐") {
        const inserted = transaction.insert(course_marks)
          .values({ course_id: courseId, date, dose_key: key, mark })
          .onConflictDoNothing().returning(columns).get();

        if (inserted) return inserted;
      }

      unchanged = transaction.select(columns).from(course_marks).where(and(
        eq(course_marks.course_id, courseId), eq(course_marks.date, date),
        eq(course_marks.dose_key, key),
      )).get() ?? empty;
      return false;
    }

    const row = and(eq(course_marks.id, previous.id), eq(course_marks.mark, previous.mark));

    if (mark === "☐") {
      if (transaction.delete(course_marks).where(row).returning(columns).get()) return empty;
    } else {
      const updated = transaction.update(course_marks).set({ mark })
        .where(row).returning(columns).get();

      if (updated) return updated;
    }

    return say("that dose mark changed meanwhile");
  });

  return saved || unchanged || false;
}

export function setDayNote(courseId, date, text, noteId = null) {
  return Course.transaction(transaction => {
    const course = findCourseWithSchedule(courseId, transaction);

    if (!course) return say(gone);
    const result = contract.dayNote(course, { date, text });

    if (!result.valid) return say(result.problem);
    const note = result.value.text;
    const columns = { id: course_day_notes.id, note: course_day_notes.note };

    if (noteId == null) {
      if (!note) return true;
      return transaction.insert(course_day_notes).values({ course_id: courseId, date, note })
        .onConflictDoNothing().returning(columns).get() || say("that day note changed meanwhile");
    }

    const query = note ? transaction.update(course_day_notes).set({ note })
      : transaction.delete(course_day_notes);

    return query.where(eq(course_day_notes.id, noteId)).returning(columns).get()
      || say("that day note changed meanwhile");
  });
}
