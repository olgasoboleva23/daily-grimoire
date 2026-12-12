// Medication names and taken doses shown in the food journal.
import { CourseMedicine } from "#/entities/course/index.js";
import { lastDay } from "#/shared/lib/ranges.js";

export function forFood(course) {
  const labels = CourseMedicine.labelsOf(course.record.meds);
  const code = Object.fromEntries(course.columns.map(c => [c.key, c.code]));

  return {
    course, name: course.name,
    meds: course.meds.map(m => {
      const { ranges } = m;

      return { code: labels.get(m.code), name: m.name, days: lastDay(ranges), ranges };
    }),
    taken: new Map(Object.entries(course.marks).map(([date, marks]) => [date,
      new Set(Object.keys(marks)
        .filter(k => marks[k].mark === "✅" && code[k]).map(k => code[k]))])),
  };
}
