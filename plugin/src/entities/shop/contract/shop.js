// Values entered for a reward or a purchase.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";
import { amount } from "#/shared/lib/format.js";

const purchaseSchema = v.object({
  name: v.pipe(v.string(), v.nonEmpty("enter a reward name")),
  price: v.pipe(v.number(), v.finite("enter a reward price")),
  date: v.pipe(v.string(), v.check(isDate, "choose a purchase date")),
});

export const purchase = (name, price, date) => check(purchaseSchema, { name, price, date });

const rewardSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("enter a reward name")),
  cost: v.pipe(v.union([v.string(), v.number()]), v.transform(amount),
    v.check(Number.isFinite, "enter a reward cost")),
});

export const reward = input => check(rewardSchema, input);
