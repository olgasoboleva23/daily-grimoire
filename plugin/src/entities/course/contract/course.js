// Validate course input and convert between window values and plain stored records.
import { t } from "#/shared/i18n/index.js";
import omitBy from "lodash/omitBy.js";
import isNil from "lodash/isNil.js";
import * as schema from "./course.yaml";
import {
  formatRanges, inRanges, MAX_DAY, parseRanges, rangesProblem,
} from "#/shared/lib/ranges.js";
import { diffDays } from "#/shared/lib/dates.js";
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

    if (bad) return fail(t("widgets.course.invalidRange", { name, bad }) +
      t("widgets.course.rangeExample", { max: MAX_DAY }));
    meds[i] = {
      ...(group.id == null ? {} : { id: group.id }), name, code: codes[i], dose,
      times: TIME_KEYS.filter(key => group[key]), meal, ranges: parseRanges(ranges),
    };
  }

  return result;
}

export function mark(course, input) {
  const result = check(schema.doseMark, input);

  if (!result.valid) return result;
  const { key, date } = result.value;

  const column = course.columns.find(column => column.key === key);

  if (!column)
    return fail(t("widgets.course.missingDose"));
  return inRanges(column.ranges, diffDays(date, course.start) + 1)
    ? result : fail(t("widgets.course.courseDate"));
}

export function dayNote(course, input) {
  const result = check(schema.dayNote, input);

  if (!result.valid) return result;
  return course.isRunning(result.value.date) ? result : fail(t("widgets.course.courseDate"));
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
    const { course_id, position, ...fields } = group;

    return {
      ...omitBy(fields, isNil), ranges: formatRanges(ranges),
      ...Object.fromEntries(TIME_KEYS.map(key => [key, times.includes(WHEN[key][0])])),
    };
  }),
  start: rec.start, notes: rec.notes ?? "",
});
