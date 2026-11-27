// Validate course input and convert between window values and plain stored records.
import * as schema from "./course.yaml";
import {
  formatRanges, MAX_DAY, parseRanges, rangesProblem,
} from "#/shared/lib/ranges.js";
import { check, fail, ok } from "#/shared/lib/check.js";
import { CourseMedicine, TIME_KEYS, WHEN } from "../model/courseMedicine.js";

export const MARKS = schema.mark.enum;

export function course(input) {
  const result = check(schema.course, input);

  if (!result.valid) return result;
  const { meds, start = "", notes = "" } = input;
  const codes = CourseMedicine.codesOf(meds);
  const stored = [];

  for (const [i, group] of meds.entries()) {
    const name = group.name.trim();
    const ranges = Array.isArray(group.ranges) ? formatRanges(group.ranges) : group.ranges;
    const bad = rangesProblem(ranges);

    if (bad) return fail(`days of «${name}»: can't read «${bad}» ` +
      `(like 1-30, 45-60, 70; up to ${MAX_DAY})`);
    stored.push({
      name, code: codes[i], dose: group.dose ?? "", times: TIME_KEYS.filter(key => group[key]),
      meal: group.meal ?? "any", ranges: parseRanges(ranges),
    });
  }

  return ok({ start: start.trim(), meds: stored, notes: notes.trim() });
}

export function mark(course, input) {
  const result = check(schema.doseMark, input);

  if (!result.valid) return result;
  const { key, mark, date } = input;

  if (!course.columns.some(column => column.key === key))
    return fail("that dose is no longer in the course");
  return course.isRunning(date) ? ok({ mark, key, date }) : fail("choose a date of this course");
}

export function dayNote(course, input) {
  const result = check(schema.dayNote, input);

  if (!result.valid) return result;
  const { text, date } = input;

  if (!course.isRunning(date)) return fail("choose a date of this course");
  return ok({ text: text.trim(), date });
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
