// Permitted cycle boundary and its calendar date.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";

const problem = "choose a cycle boundary and date";
const boundarySchema = v.object({
  kind: v.pipe(v.string(), v.picklist(["start", "end"], problem)),
  date: v.pipe(v.string(), v.check(isDate, problem)),
});

export const records = v.record(v.string(), boundarySchema);

export const day = (kind, date) => check(boundarySchema, { kind, date });
