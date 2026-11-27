// Validate course input and convert between window values and plain stored records.
import * as schema from "./course.yaml";
import {
  formatRanges, MAX_DAY, parseRanges, rangesProblem,
} from "#/shared/lib/ranges.js";
import { check, fail } from "#/shared/lib/check.js";
import { CourseMedicine, TIME_KEYS, WHEN } from "../model/courseMedicine.js";

export const MARKS = schema.mark.enum;

export function course(input) {
  const result = check(schema.course, input);

  if (!result.valid) return result;
  const { meds } = result.value;
  const codes = CourseMedicine.codesOf(meds);

  for (const [i, group] of meds.entries()) {
    const { name, dose, meal } = group;
    const ranges = Array.isArray(group.ranges) ? formatRanges(group.ranges) : group.ranges;
    const bad = rangesProblem(ranges);

    if (bad) return fail(`days of «${name}»: can't read «${bad}» ` +
      `(like 1-30, 45-60, 70; up to ${MAX_DAY})`);
    meds[i] = {
      name, code: codes[i], dose, times: TIME_KEYS.filter(key => group[key]),
      meal, ranges: parseRanges(ranges),
    };
  }

  return result;
}

export function mark(course, input) {
  const result = check(schema.doseMark, input);

  if (!result.valid) return result;
  const { key, date } = result.value;

  if (!course.columns.some(column => column.key === key))
    return fail("that dose is no longer in the course");
  return course.isRunning(date) ? result : fail("choose a date of this course");
}

export function dayNote(course, input) {
  const result = check(schema.dayNote, input);

  if (!result.valid) return result;
  return course.isRunning(result.value.date) ? result : fail("choose a date of this course");
}

export const courseOf = (v, today) => ({
  start: v.start?.trim() || today, meds: v.meds, notes: v.notes,
  marks: {}, dayNotes: {},
});

export const edited = (rec, v) => ({
  ...rec, start: v.start || rec.start, meds: v.meds, notes: v.notes,
});

export const formValues = rec => ({
  meds: rec.meds.map(group => {
    const { ranges, times } = new CourseMedicine(group);

    return {
      ...group, ranges: formatRanges(ranges),
      ...Object.fromEntries(TIME_KEYS.map(key => [key, times.includes(WHEN[key][0])])),
    };
  }),
  start: rec.start, notes: rec.notes,
});
