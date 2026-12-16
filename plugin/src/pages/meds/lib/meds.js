// Tab and picker choices, dose mark order and time labels for the Medication page.
import { d, t } from "#/shared/i18n/index.js";
import { CourseContract } from "#/entities/course/index.js";

const { MARKS } = CourseContract;

export const next = mark => MARKS[(MARKS.indexOf(mark) + 1) % MARKS.length];

export const TIMES = {
  "☀️": t("widgets.meds.morning"), "🌤": t("widgets.meds.daytime"),
    "🌙": t("widgets.meds.night"), "": t("widgets.meds.any"),
};

export function courseList(courses, today) {
  const counts = new Map();

  for (const course of courses) {
    counts.set(course.start, (counts.get(course.start) ?? 0) + 1);
  }

  return courses.map(course => {
    const { name, start } = course;
    const date = d(start, { day: "numeric", month: "short", timeZone: "UTC" });

    return {
      id: course.id, name, start, archived: course.archived,
      label: counts.get(start) > 1 ? `${date} · ${name}` : date,
      title: `${name} · ${date}`, running: course.isRunning(today),
    };
  }).sort((a, b) => b.running - a.running || b.start.localeCompare(a.start));
}
