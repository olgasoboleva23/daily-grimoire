// Test records use the labels visible in the grid. Production writes use numeric dose IDs.
import { CourseMedicine, WHEN } from "#/entities/course/model/courseMedicine.js";
import { CourseDose } from "#/entities/course/model/courseDose.js";
import { Course } from "#/entities/course/model/course.js";
import { CourseOperations } from "#/entities/course/operation/course.js";
import { Note } from "#/entities/note/index.js";
import { addDays } from "#/shared/lib/dates.js";
import { rangesOf } from "#/shared/lib/ranges.js";

const symbol = time => WHEN[time]?.[0] ?? "";

export function asCourse(record, id) {
  const meds = record.meds.map((m, i) => ({ ...m, id: i + 1 }));
  const labels = CourseMedicine.codesOf(meds);
  const doses = [];
  for (const [i, m] of meds.entries()) {
    for (const daytime of m.times?.length ? m.times : ["any"]) {
      for (const { from, to } of rangesOf(m)) {
        for (let n = from; n <= to; n++) {
          const date = addDays(record.start, n - 1);
          const value = record.marks?.[date]?.[labels[i] + symbol(daytime)];
          doses.push({ id: doses.length + 1, medicine_id: m.id, date, daytime, scheduled: true,
            mark: value?.mark ?? value ?? null });
        }
      }
    }
  }
  const dayNotes = Object.fromEntries(Object.entries(record.dayNotes ?? {}).map(([date, note]) =>
    [date, { note }]));
  return new Course({ ...record, meds, doses, dayNotes }, id);
}

export function seedCourses(records) {
  return Course.transaction(() => {
    CourseDose.delete().run();
    Course.delete().run();
    for (const [key, record] of Object.entries(records)) {
      const { start, notes, archived, meds, marks, dayNotes } = record;
      const id = Number(key);
      Course.insert().values({ id, start, is_archived: archived }).run();
      new CourseOperations(Course).saveSchedule(new Course({ start, meds: [], notes: "" }, id),
        { start, notes, meds: meds.map(m => ({ ...m, ranges: rangesOf(m), times: m.times ?? [] })) });
      const course = CourseOperations.index().find(c => c.id === id);
      const columns = course.columns;
      for (const dose of course.doses) {
        const col = columns.find(c => c.medicineId === dose.medicine_id && c.daytime === dose.daytime);
        const mark = marks?.[dose.date]?.[col.code + col.time];
        if (mark) CourseDose.update(dose.id, { mark });
      }
      for (const [date, text] of Object.entries(dayNotes ?? {}))
        Note.insert().values({ owner_kind: "course", owner_id: id, target_kind: "course",
          target_id: id, date, text }).run();
    }
    return true;
  });
}

export async function readCourses() {
  const records = {};
  for (const course of await CourseOperations.index()) {
    const { start, notes, meds, dayNotes } = course.record;
    const rec = records[course.id] = { start, notes, meds: [], marks: {}, dayNotes: {} };
    if (course.archived) rec.archived = true;
    const labels = CourseMedicine.codesOf(meds);
    rec.meds = meds.map(({ name, dose, meal, times, ranges }, i) =>
      ({ name, dose, meal, code: labels[i], times, ranges }));
    const columns = course.columns;
    for (const { medicine_id, date, daytime, mark } of course.doses) {
      if (!mark) continue;
      const col = columns.find(c => c.medicineId === medicine_id && c.daytime === daytime);
      (rec.marks[date] ??= {})[col.code + col.time] = mark;
    }
    for (const [date, { note }] of Object.entries(dayNotes)) rec.dayNotes[date] = note;
  }
  return records;
}
