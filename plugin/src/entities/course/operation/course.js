// A course editor owns its schedule. Dose marks and daily notes each change their own row.
import { t } from "#/shared/i18n/index.js";
import { CourseMedicine } from "../model/courseMedicine.js";
import { CourseMark } from "../model/courseMark.js";
import { CourseDayNote } from "../model/courseDayNote.js";
import { and, eq, inArray, sql } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { todayYmd } from "#/shared/lib/dates.js";
import {
  medication_courses, course_medicines, course_marks, course_day_notes,
} from "#/shared/db/index.js";
import * as contract from "../contract/course.js";
import { Course } from "../model/course.js";

export class CourseOperations extends RecordOperations {
  missingRecordMessage = t("widgets.course.missing");

  static show(id) {
    return Course.read(() => {
      const row = Course.find(id);

      if (!row) return null;
      const meds = CourseMedicine.select()
        .where(eq(course_medicines.course_id, id))
        .orderBy(course_medicines.position).all();

      return new Course({ ...row, meds }, row.id);
    });
  }

  static index() {
    return Course.read(() => {
      const courses = new Map(Course.all().map(row =>
        [row.id, { ...row, meds: [], marks: {}, dayNotes: {} }]));

      const medicines = CourseMedicine.select()
        .orderBy(course_medicines.position).all();

      for (const row of medicines)
        courses.get(row.course_id).meds.push(row);
      for (const row of CourseMark.all()) {
        const history = courses.get(row.course_id).marks;
        (history[row.date] ??= {})[row.dose_key] = { id: row.id, mark: row.mark };
      }

      for (const row of CourseDayNote.all())
        courses.get(row.course_id).dayNotes[row.date] = { id: row.id, note: row.note };
      return [...courses.values()].map(row => new Course(row, row.id));
    });
  }

  createCourse = values => this.apply(contract.course(values), value => {
    const { start, meds, notes } = contract.courseOf(value, todayYmd());

    return Course.transaction(() => {
      const { id } = Course.insert().values({ start, notes })
        .returning({ id: medication_courses.id }).get();

      for (const [position, { id: _id, ...medicine }] of meds.entries())
        CourseMedicine.insert()
          .values({ ...medicine, course_id: id, position }).run();
      return id;
    });
  });

  saveCourse = async (id, values, before) => {
    let status = "gone";
    const saved = await Course.transaction(() => {
      const course = CourseOperations.show(id);

      if (!course) return this.say(this.missingRecordMessage);
      if (!RecordOperations.matches(contract.formValues(course.record), before)) {
        status = "changed";
        return this.say(t("widgets.course.changed"));
      }

      status = null;
      return this.apply(contract.course(values),
        value => this.saveSchedule(course, value));
    });

    return saved ? "saved" : status;
  };

  saveSchedule(course, value) {
    const { id } = course;
    const { start, meds, notes } = contract.edited(course.record, value);
    const existing = new Map(course.record.meds.map(row => [row.id, row]));
    const kept = meds.flatMap(m => m.id == null ? [] : [m.id]);

    if (kept.some(key => !existing.has(key)) || new Set(kept).size !== kept.length)
      return this.say(t("widgets.course.missingMedicine"));
    const removed = [...existing.keys()].filter(key => !kept.includes(key));
    const moved = meds.filter((m, i) => m.id != null && existing.get(m.id).position !== i);

    if (removed.length)
      CourseMedicine.delete().where(inArray(course_medicines.id, removed)).run();
    // Free their old positions before assigning the final order (including a swap).
    if (moved.length) CourseMedicine.updateTable()
      .set({ position: sql`-1 - ${course_medicines.position}` })
      .where(inArray(course_medicines.id, moved.map(m => m.id))).run();
    for (const [position, { id: key, ...medicine }] of meds.entries()) {
      const fields = { ...medicine, position, course_id: id };

      if (key == null) CourseMedicine.insert().values(fields).run();
      else if (!RecordOperations.matches(existing.get(key), { id: key, ...fields }))
        CourseMedicine.updateTable().set(fields)
          .where(eq(course_medicines.id, key)).run();
    }

    Course.updateTable().set({ start, notes })
      .where(eq(medication_courses.id, id)).run();
    return true;
  }

  setCourseArchived = async (id, archived) =>
    await Course.update(id, { is_archived: archived }) || this.say(this.missingRecordMessage);

  markDose = async (courseId, date, key, mark, previous = { id: null, mark: "☐" }) => {
    let unchanged;
    const saved = await Course.transaction(() => {
      const course = CourseOperations.show(courseId);
      const result = this.checkRecord(course,
        current => contract.mark(current, { date, key, mark }));

      if (!result.valid) return this.say(result.problem);
      const columns = { id: course_marks.id, mark: course_marks.mark };
      const empty = { id: null, mark: "☐" };

      if (previous.id == null) {
        if (mark !== "☐") {
          const inserted = CourseMark.insert()
            .values({ course_id: courseId, date, dose_key: key, mark })
            .onConflictDoNothing().returning(columns).get();

          if (inserted) return inserted;
        }

        unchanged = CourseMark.select(columns).where(and(
          eq(course_marks.course_id, courseId), eq(course_marks.date, date),
          eq(course_marks.dose_key, key),
        )).get() ?? empty;
        return false;
      }

      const row = and(eq(course_marks.id, previous.id), eq(course_marks.mark, previous.mark));

      if (mark === "☐") {
        if (CourseMark.delete().where(row).returning(columns).get()) return empty;
      } else {
        const updated = CourseMark.updateTable().set({ mark })
          .where(row).returning(columns).get();

        if (updated) return updated;
      }

      return this.say(t("widgets.course.markChanged"));
    });

    return saved || unchanged || false;
  };

  setDayNote = (courseId, date, text, noteId = null) => {
    return Course.transaction(() => {
      const course = CourseOperations.show(courseId);
      const result = this.checkRecord(course,
        current => contract.dayNote(current, { date, text }));

      if (!result.valid) return this.say(result.problem);
      const note = result.value.text;
      const columns = { id: course_day_notes.id, note: course_day_notes.note };

      if (noteId == null) {
        if (!note) return true;
        return CourseDayNote.insert().values({ course_id: courseId, date, note })
          .onConflictDoNothing().returning(columns).get()
          || this.say(t("widgets.course.noteChanged"));
      }

      const query = note ? CourseDayNote.updateTable().set({ note })
        : CourseDayNote.delete();

      return query.where(eq(course_day_notes.id, noteId)).returning(columns).get()
        || this.say(t("widgets.course.noteChanged"));
    });
  };
}

export const { createCourse, saveCourse, setCourseArchived, markDose, setDayNote } =
  new CourseOperations(Course);
