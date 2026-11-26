// Values in one reward purchase line.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";

const purchaseSchema = v.object({
  name: v.pipe(v.string(), v.nonEmpty("enter a reward name")),
  price: v.pipe(v.number(), v.finite("enter a reward price")),
  date: v.pipe(v.string(), v.check(isDate, "choose a purchase date")),
});

export const purchase = (name, price, date) => check(purchaseSchema, { name, price, date });
