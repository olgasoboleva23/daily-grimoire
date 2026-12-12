// Tab and picker choices, dose mark order and time labels for the Medication page.
import { dayLabel } from "#/shared/lib/dates.js";
import { contract } from "#/entities/course/index.js";

const { MARKS } = contract;

export const next = mark => MARKS[(MARKS.indexOf(mark) + 1) % MARKS.length];

export const TIMES = {
  "☀️": "☀️ утро", "🌤": "🌤 днём", "🌙": "🌙 на ночь", "": "в любое время",
};

export function courseList(courses, today) {
  const counts = new Map();

  for (const course of Object.values(courses)) {
    counts.set(course.start, (counts.get(course.start) ?? 0) + 1);
  }

  return Object.entries(courses).map(([id, course]) => {
    const { name, start } = course;
    const date = dayLabel(start).split(",")[0];

    return {
      id: Number(id), name, start, archived: course.archived,
      label: counts.get(start) > 1 ? `${date} · ${name}` : date,
      title: `${name} · ${date}`, running: course.isRunning(today),
    };
  }).sort((a, b) => b.running - a.running || b.start.localeCompare(a.start));
}
