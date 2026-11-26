// Validate course input and convert between window values and plain stored records.
import * as v from "valibot";
import {
  formatRanges, MAX_DAY, parseRanges, rangesProblem,
} from "#/shared/lib/ranges.js";
import { check, fail } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";
import { CourseMedicine, TIME_KEYS, WHEN } from "../model/courseMedicine.js";

export const MARKS = ["☐", "✅", "❌"];

const text = v.pipe(v.string(), v.trim());
const medicineFields = v.object({
  name: v.pipe(text, v.nonEmpty("enter the medicine name")),
  code: v.optional(v.string()),
  dose: v.optional(v.string(), ""),
  meal: v.optional(v.string(), "any"),
  morning: v.optional(v.boolean()), day: v.optional(v.boolean()), evening: v.optional(v.boolean()),
  ranges: v.optional(v.union([
    v.string(),
    v.pipe(v.array(v.object({ from: v.number(), to: v.number() })), v.transform(formatRanges)),
  ]), ""),
});

function toStoredMedicines(meds) {
  const codes = CourseMedicine.codesOf(meds);

  return meds.map((group, i) => ({
    name: group.name, code: codes[i], dose: group.dose, times: TIME_KEYS.filter(key => group[key]),
    meal: group.meal, ranges: parseRanges(group.ranges),
  }));
}

const courseSchema = v.pipe(
  v.object({
    meds: v.pipe(v.array(medicineFields), v.nonEmpty("enter a medicine")),
    start: v.optional(text, ""), notes: v.optional(text, ""),
  }),
  v.rawCheck(({ dataset, addIssue }) => {
    for (const group of dataset.value.meds) {
      const bad = rangesProblem(group.ranges);

      if (bad) {
        addIssue({ message: `days of «${group.name}»: can't read «${bad}» ` +
          `(like 1-30, 45-60, 70; up to ${MAX_DAY})` });
        return;
      }
    }
  }),
  v.transform(({ start, meds, notes }) => ({ start, meds: toStoredMedicines(meds), notes })),
);

const courseDate = v.pipe(v.string(), v.check(isDate, "choose a date of this course"));
const doseMark = v.object({
  mark: v.pipe(v.string(), v.picklist(MARKS, "choose a dose mark")), key: v.string(),
  date: courseDate,
});
const note = v.object({ text, date: courseDate });

export const course = input => check(courseSchema, input);

export function mark(course, input) {
  const result = check(doseMark, input);

  if (!result.valid) return result;
  if (!course.columns.some(column => column.key === result.value.key))
    return fail("that dose is no longer in the course");
  return course.isRunning(result.value.date) ? result : fail("choose a date of this course");
}

export function dayNote(course, input) {
  const result = check(note, input);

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
