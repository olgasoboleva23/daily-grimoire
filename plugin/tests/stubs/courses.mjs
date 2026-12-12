// Course fixtures use the old vault export shape. SQLite assigns IDs to each child row.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { Course } from "#/entities/course/model/course.js";
import {
  medication_courses, course_medicines, course_marks, course_day_notes,
} from "#/shared/db/tables.js";

export function seedCourses(records) {
  return Course.transaction(() => {
    RecordModel.delete(medication_courses).run();
    for (const [key, { start, notes, archived, meds, marks, dayNotes }] of Object.entries(records)) {
      const id = Number(key);
      RecordModel.insert(medication_courses).values({ id, start, notes, is_archived: archived }).run();
      for (const [position, medicine] of meds.entries())
        RecordModel.insert(course_medicines).values({ ...medicine, course_id: id, position }).run();
      for (const [date, day] of Object.entries(marks ?? {}))
        for (const [dose_key, mark] of Object.entries(day))
          RecordModel.insert(course_marks).values({ course_id: id, date, dose_key, mark }).run();
      for (const [date, note] of Object.entries(dayNotes ?? {}))
        RecordModel.insert(course_day_notes).values({ course_id: id, date, note }).run();
    }
    return true;
  });
}

export function readCourses() {
  return Course.read(() => {
    const records = {};
    for (const { id, start, notes, is_archived } of RecordModel.select().from(medication_courses).all()) {
      const rec = records[id] = { start, meds: [], marks: {}, dayNotes: {} };
      if (notes != null) rec.notes = notes;
      if (is_archived != null) rec.archived = is_archived;
    }
    for (const { id, position, course_id, ...fields } of RecordModel.select().from(course_medicines)
      .orderBy(course_medicines.position).all())
      records[course_id].meds.push(Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null)));
    for (const { course_id, date, dose_key, mark } of RecordModel.select().from(course_marks).all())
      (records[course_id].marks[date] ??= {})[dose_key] = mark;
    for (const { course_id, date, note } of RecordModel.select().from(course_day_notes).all())
      records[course_id].dayNotes[date] = note;
    return records;
  });
}
