// The editable fields of an item in the market catalog. Only food products carry marks.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";

const productFields = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("enter an item name")),
  type: v.pipe(v.string(), v.nonEmpty("choose a category")),
  marks: v.optional(v.array(v.string())),
});

export const product = input => check(productFields, input);

export function catalogRecord({ name, type, marks }, current = {}) {
  const result = { ...current, name, type };

  if (type === "food" && marks !== undefined) result.marks = marks;
  else delete result.marks;
  return result;
}

const needText = v.pipe(v.optional(v.string(), ""), v.trim(),
  v.transform(s => s.replace(/\[/g, "(").replace(/\]/g, ")").replace(/[\r\n]+/g, " ")));
const shoppingRequests = v.array(v.object({
  item: v.pipe(v.string(), v.regex(/^m\d+$/)), dish: needText, amount: needText,
}));

export const requests = input => check(shoppingRequests, input);
