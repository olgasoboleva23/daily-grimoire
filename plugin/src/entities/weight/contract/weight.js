// Stored measurements and the positive measurement accepted by the weight card.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { amount } from "#/shared/lib/format.js";
import { isDate } from "#/shared/lib/dates.js";

export const records = v.record(v.string(), v.object({
  date: v.pipe(v.string(), v.check(isDate)), kg: v.pipe(v.number(), v.finite()),
}));

const weightSchema = v.pipe(
  v.union([v.number(), v.string()]),
  v.transform(amount),
  v.check(kg => Number.isFinite(kg) && kg > 0, "enter a weight greater than zero"),
);

export const weight = typed => check(weightSchema, typed);
