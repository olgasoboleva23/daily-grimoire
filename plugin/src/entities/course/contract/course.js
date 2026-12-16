// Validate course input and convert between window values and plain stored records.
import { t } from "#/shared/i18n/index.js";
import omitBy from "lodash/omitBy.js";
import isNil from "lodash/isNil.js";
import * as schema from "./course.yaml";
import {
  formatRanges, inRanges, MAX_DAY, parseRanges, rangesProblem,
} from "#/shared/lib/ranges.js";
import { diffDays } from "#/shared/lib/dates.js";
import { check, fail, ok } from "#/shared/lib/check.js";
import { CourseMedicine, TIME_KEYS, WHEN } from "../model/courseMedicine.js";

export class CourseContract {
  static MARKS = schema.mark.enum;

  static schedule(input) {
    const result = check(schema.course, input);

    if (!result.valid) return result;
    const { meds, start } = result.value;

    if (start && !schema.date(start)) return fail(t("app.validation.courseDate"));
    const codes = CourseMedicine.codesOf(meds);

    if (new Set(codes).size !== codes.length) return fail(t("widgets.course.duplicateCode"));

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

  static markDose(course, input) {
    const result = check(schema.doseMark, input);

    if (!result.valid) return result;
    const { key, date } = result.value;

    const column = course.columns.find(column => column.key === key);

    if (!column)
      return fail(t("widgets.course.missingDose"));
    return inRanges(column.ranges, diffDays(date, course.start) + 1)
      ? result : fail(t("widgets.course.courseDate"));
  }

  static setDayNote(course, input) {
    const result = check(schema.dayNote, input);

    if (!result.valid) return result;
    return course.isRunning(result.value.date) ? result : fail(t("widgets.course.courseDate"));
  }

  static create(formValues, today) {
    const result = this.schedule(formValues);

    if (!result.valid) return result;
    const { start, meds, notes } = result.value;

    return ok({ start: start || today, meds, notes, marks: {}, dayNotes: {} });
  }

  static update(formValues, originalCourse) {
    const result = this.schedule(formValues);

    if (!result.valid) return result;
    const { start, meds, notes } = result.value;
    const ids = new Set(originalCourse.meds.map(m => m.id));

    for (const { id } of meds)
      if (id != null && !ids.delete(id)) return fail(t("widgets.course.missingMedicine"));

    return ok({ ...originalCourse, start: start || originalCourse.start, meds, notes });
  }

  static formValues = rec => ({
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
}
