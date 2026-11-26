// Validate journal changes and the editable food settings.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";

const date = v.pipe(v.string(), v.check(isDate, "choose a date"));
const id = v.pipe(v.string(), v.nonEmpty("choose an item"));
const eatenSchema = v.object({ date, id });
const removalSchema = v.object({ date, index: v.pipe(v.number(), v.integer(), v.minValue(0)) });
const noteSchema = v.object({ date, text: v.pipe(v.string(), v.trim()) });
const markText = v.pipe(v.string(), v.trim(), v.nonEmpty("enter an icon and a name"));
const marksSchema = v.array(v.object({
  tag: v.nullish(v.string()), icon: markText, name: markText,
}));

export const eaten = input => check(eatenSchema, input);

export const removal = input => check(removalSchema, input);

export const note = input => check(noteSchema, input);

export const marks = input => check(marksSchema, input);

export const trainingTask = input => check(id, input);
