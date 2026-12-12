// Course fixtures use the old vault export shape. SQLite assigns IDs to each child row.
import { CourseMedicine } from "#/entities/course/model/courseMedicine.js";
import { CourseMark } from "#/entities/course/model/courseMark.js";
import { CourseDayNote } from "#/entities/course/model/courseDayNote.js";
import { Course } from "#/entities/course/model/course.js";
import { course_medicines } from "#/shared/db/tables.js";

export function seedCourses(records) {
  return Course.transaction(() => {
    Course.delete().run();
    for (const [key, { start, notes, archived, meds, marks, dayNotes }] of Object.entries(records)) {
      const id = Number(key);
      Course.insert().values({ id, start, notes, is_archived: archived }).run();
      for (const [position, medicine] of meds.entries())
        CourseMedicine.insert().values({ ...medicine, course_id: id, position }).run();
      for (const [date, day] of Object.entries(marks ?? {}))
        for (const [dose_key, mark] of Object.entries(day))
          CourseMark.insert().values({ course_id: id, date, dose_key, mark }).run();
      for (const [date, note] of Object.entries(dayNotes ?? {}))
        CourseDayNote.insert().values({ course_id: id, date, note }).run();
    }
    return true;
  });
}

export function readCourses() {
  return Course.read(() => {
    const records = {};
    for (const { id, start, notes, is_archived } of Course.select().all()) {
      const rec = records[id] = { start, meds: [], marks: {}, dayNotes: {} };
      if (notes != null) rec.notes = notes;
      if (is_archived != null) rec.archived = is_archived;
    }
    for (const { id, position, course_id, ...fields } of CourseMedicine.select()
      .orderBy(course_medicines.position).all())
      records[course_id].meds.push(Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null)));
    for (const { course_id, date, dose_key, mark } of CourseMark.select().all())
      (records[course_id].marks[date] ??= {})[dose_key] = mark;
    for (const { course_id, date, note } of CourseDayNote.select().all())
      records[course_id].dayNotes[date] = note;
    return records;
  });
}
