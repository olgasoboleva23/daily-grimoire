// Medication names and taken doses shown in the food journal.
import { Course, CourseMedicine } from "#/entities/course/index.js";
import { lastDay } from "#/shared/lib/ranges.js";

export function forFood(id, rec) {
  const course = new Course(rec, id);
  const labels = CourseMedicine.labelsOf(rec.meds);
  const code = Object.fromEntries(course.columns.map(c => [c.key, c.code]));

  return {
    id, name: course.name, start: rec.start, days: course.days,
    meds: course.meds.map(m => {
      const { ranges } = m;

      return { code: labels.get(m.code), name: m.name, days: lastDay(ranges), ranges };
    }),
    taken: new Map(Object.entries(course.marks).map(([date, marks]) => [date,
      new Set(Object.keys(marks).filter(k => marks[k] === "✅" && code[k]).map(k => code[k]))])),
  };
}
