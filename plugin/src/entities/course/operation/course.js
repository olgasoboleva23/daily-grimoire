// Schedules define the plan. Dated doses keep their identity across edits to that plan.
import { and, eq, getTableColumns, inArray, isNull, sql } from "drizzle-orm";
import { t } from "#/shared/i18n/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { parseRanges } from "#/shared/lib/ranges.js";
import {
  medication_courses, course_medicines, course_schedules, course_doses, notes,
} from "#/shared/db/index.js";
import { Note } from "#/entities/note/@x/course.js";
import { CourseContract } from "../contract/course.js";
import { Course } from "../model/course.js";
import { CourseMedicine, TIME_KEYS } from "../model/courseMedicine.js";
import { CourseDose } from "../model/courseDose.js";
import { CourseSchedule } from "../model/courseSchedule.js";

export class CourseOperations extends RecordOperations {
  missingRecordMessage = t("widgets.course.missing");

  static show(id) {
    return Course.read(() => this.#courses(id)[0] ?? null);
  }

  static index() {
    return Course.read(() => CourseOperations.#courses());
  }

  static #courses(id = undefined) {
    const rows = id == null ? Course.all() : [Course.find(id)].filter(Boolean);
    const courses = new Map(rows.map(row => [row.id, {
      ...row, meds: [], archivedMeds: [], doses: [], dayNotes: {}, notes: "",
    }]));

    if (!rows.length) return [];
    const medicines = CourseMedicine.select()
      .where(id == null ? undefined : and(eq(course_medicines.course_id, id),
        eq(course_medicines.is_archived, false)))
      .orderBy(course_medicines.position).all();
    const byId = new Map();

    for (const row of medicines) {
      const course = courses.get(row.course_id);
      const medicine = { ...row, schedules: [] };

      byId.set(row.id, medicine);
      (row.is_archived ? course.archivedMeds : course.meds).push(medicine);
    }

    const filter = id == null ? undefined : inArray(course_schedules.medicine_id, [...byId.keys()]);

    for (const rule of CourseSchedule.select().where(filter).all())
      byId.get(rule.medicine_id).schedules.push(rule);
    for (const medicine of byId.values()) {
      const { schedules } = medicine;

      medicine.times = TIME_KEYS.filter(time => schedules.some(s => s.daytime === time));
      medicine.ranges = parseRanges(schedules.map(s => ({ from: s.day_from, to: s.day_to })));
    }

    // The editor only needs the prescription, not every dated intake.
    if (id == null) {
      const doses = CourseDose.select({
        ...getTableColumns(course_doses),
        scheduled: sql`EXISTS (SELECT 1 FROM course_schedule_dates s
          WHERE s.medicine_id = ${course_doses}.medicine_id
            AND s.daytime = ${course_doses}.daytime
            AND ${course_doses}.date BETWEEN s.first_date AND s.last_date)`.mapWith(Boolean),
      }).orderBy(course_doses.id).all();

      for (const dose of doses) courses.get(byId.get(dose.medicine_id).course_id).doses.push(dose);
    }

    const courseNotes = Note.select().where(and(eq(notes.target_kind, "course"),
      id == null ? undefined : eq(notes.target_id, id))).all();

    for (const note of courseNotes) {
      const course = courses.get(note.target_id);

      if (note.date == null) {
        course.notes = note.text;
        course.noteId = note.id;
      } else course.dayNotes[note.date] = { id: note.id, note: note.text };
    }

    return [...courses.values()].map(row => new Course(row, row.id));
  }

  #scheduleError = error => {
    const { message } = error.cause ?? error;

    if (message === "overlapping medicine schedules" || message === "dose outside schedule")
      return this.say(t("widgets.course.courseDate"));
    if (message === "archived medicine has a schedule")
      return this.say(t("widgets.course.missingMedicine"));
    if (message === "invalid course note") return this.say(this.missingRecordMessage);
    throw error;
  };

  createCourse = values => this.apply(CourseContract.create(values, todayYmd()),
    ({ start, meds, notes }) => Course.transaction(() => {
      const { id } = Course.insert().values({ start })
        .returning({ id: medication_courses.id }).get();

      for (const [position, medicine] of meds.entries())
        this.#saveMedicine(id, position, medicine, start);
      if (notes) this.#writeNote(id, null, notes);
      return id;
    }).catch(this.#scheduleError));

  saveCourse = async (id, values, before) => {
    let status = "gone";
    const saved = await Course.transaction(() => {
      const course = CourseOperations.show(id);

      if (!course) return this.say(this.missingRecordMessage);
      if (!RecordOperations.matches(CourseContract.formValues(course.record), before)) {
        status = "changed";
        return this.say(t("widgets.course.changed"));
      }

      status = null;
      return this.apply(CourseContract.update(values, course.record),
        value => this.saveSchedule(course, value));
    }).catch(this.#scheduleError);

    return saved ? "saved" : status;
  };

  saveSchedule(course, { start, meds, notes }) {
    const { id, record } = course;
    const existing = new Map(record.meds.map(row => [row.id, row]));
    const kept = new Set(meds.map(m => m.id));

    for (const key of existing.keys()) {
      if (kept.has(key)) continue;
      CourseSchedule.delete().where(eq(course_schedules.medicine_id, key)).run();
      CourseDose.delete().where(and(eq(course_doses.medicine_id, key), isNull(course_doses.mark)))
        .run();
      const history = CourseDose.select({ id: course_doses.id })
        .where(eq(course_doses.medicine_id, key)).limit(1).get();

      if (history) CourseMedicine.update(key, { is_archived: true });
      else CourseMedicine.delete().where(eq(course_medicines.id, key)).run();
    }

    const moved = meds.filter((m, i) => m.id != null && existing.get(m.id).position !== i);

    if (moved.length) CourseMedicine.updateTable()
      .set({ position: sql`-1 - ${course_medicines.position}` })
      .where(inArray(course_medicines.id, moved.map(m => m.id))).run();

    Course.updateChanged(id, { start }, record);
    if ((notes ?? "") !== record.notes && !this.#writeNote(id, null, notes, record.noteId))
      return false;
    for (const [position, medicine] of meds.entries())
      this.#saveMedicine(id, position, medicine, start, existing.get(medicine.id), record.start);
    return true;
  }

  #saveMedicine(courseId, position, medicine, start, before = undefined, oldStart = undefined) {
    const { name, dose, meal, times, ranges } = medicine;
    const fields = { name, dose, meal, position };
    let id = before?.id;

    if (before) CourseMedicine.updateChanged(id, fields, before);
    else id = CourseMedicine.insert().values({ ...fields, course_id: courseId })
      .returning({ id: course_medicines.id }).get().id;

    let rules = before?.schedules ?? [];

    if (!before || !RecordOperations.matches(times, before.times)
      || !RecordOperations.matches(ranges, before.ranges)) {
      const slots = times.length ? times : ["any"];

      rules = slots.flatMap(daytime => ranges.map(({ from, to }) =>
        ({ medicine_id: id, daytime, day_from: from, day_to: to })));
      this.#saveRules(before?.schedules ?? [], rules);
    } else if (start === oldStart) return;
    this.#planDoses(id, start, rules);
  }

  #saveRules(previous, rules) {
    const matches = rule => old => old.daytime === rule.daytime && old.day_from === rule.day_from;
    const removed = previous.filter(old => !rules.some(matches(old))).map(old => old.id);

    if (removed.length) CourseSchedule.delete().where(inArray(course_schedules.id, removed)).run();
    for (const rule of rules) {
      const old = previous.find(matches(rule));

      if (old) CourseSchedule.updateChanged(old.id, { day_to: rule.day_to }, old);
      else CourseSchedule.insert().values(rule).run();
    }
  }

  #planDoses(medicine_id, start, rules) {
    const rows = CourseDose.select().where(eq(course_doses.medicine_id, medicine_id)).all();
    const remaining = new Map(rows.map(row => [row.date + row.daytime, row]));
    const added = [];

    for (const { daytime, day_from, day_to } of rules) {
      for (let day = day_from; day <= day_to; day++) {
        const date = addDays(start, day - 1);

        if (!remaining.delete(date + daytime)) added.push({ medicine_id, date, daytime });
      }
    }

    const removed = [...remaining.values()].filter(row => row.mark == null).map(row => row.id);

    if (removed.length) CourseDose.delete().where(inArray(course_doses.id, removed)).run();
    if (added.length) CourseDose.insert().values(added).run();
  }

  setCourseArchived = async (id, archived) =>
    await Course.update(id, { is_archived: archived }) || this.say(this.missingRecordMessage);

  markDose = (id, mark, previous = "☐", courseId = undefined) =>
    this.apply(CourseContract.markDose(mark), value => CourseDose.transaction(() => {
      const expected = previous === "☐" ? isNull(course_doses.mark)
        : eq(course_doses.mark, previous);

      if (CourseDose.update(id, { mark: value === "☐" ? null : value }, expected))
        return { id, mark: value };
      if (courseId != null && !Course.find(courseId)) return this.say(this.missingRecordMessage);
      return this.say(CourseDose.find(id) ? t("widgets.course.markChanged")
        : t("widgets.course.missingDose"));
    }));

  #writeNote(courseId, date, text, id = null) {
    const columns = { id: notes.id, note: notes.text };

    if (id == null) {
      if (!text) return true;
      return Note.insert().values({ owner_kind: "course", owner_id: courseId,
        target_kind: "course", target_id: courseId, date, text })
        .onConflictDoNothing().returning(columns).get()
        || this.say(t("widgets.course.noteChanged"));
    }

    const query = text ? Note.updateTable().set({ text }) : Note.delete();

    return query.where(and(eq(notes.id, id), eq(notes.target_kind, "course"),
      eq(notes.target_id, courseId), date == null ? isNull(notes.date) : eq(notes.date, date)))
      .returning(columns).get() || this.say(t("widgets.course.noteChanged"));
  }

  setDayNote = (courseId, date, text, noteId = null) => Course.transaction(() => {
    const course = CourseOperations.show(courseId);
    const result = this.checkRecord(course,
      current => CourseContract.setDayNote(current, { date, text }));

    return this.apply(result, value => this.#writeNote(courseId, date, value.text, noteId));
  }).catch(this.#scheduleError);
}

export const { createCourse, saveCourse, setCourseArchived, markDose, setDayNote } =
  new CourseOperations(Course);
