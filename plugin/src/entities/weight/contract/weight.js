// Stored weight lines and the positive measurement accepted by the weight card.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { AMOUNT, amount } from "#/shared/lib/format.js";

export const WEIGHT_LINE = new RegExp(`^- (\\d{4}-\\d{2}-\\d{2}) (${AMOUNT.source})$`);

const weightSchema = v.pipe(
  v.union([v.number(), v.string()]),
  v.transform(amount),
  v.check(kg => Number.isFinite(kg) && kg > 0, "enter a weight greater than zero"),
);

export const weight = typed => check(weightSchema, typed);
