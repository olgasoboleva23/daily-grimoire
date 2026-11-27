// The editable fields of an item in the market catalog. Only food products carry marks.
import * as schema from "./product.yaml";
import { check, ok } from "#/shared/lib/check.js";

export function product(input) {
  const result = check(schema.product, input);

  if (!result.valid) return result;
  const { name, type, marks } = input;

  const value = { name: name.trim(), type };

  if ("marks" in input) value.marks = marks?.slice();
  return ok(value);
}

export function catalogRecord({ name, type, marks }, current = {}) {
  const result = { ...current, name, type };

  if (type === "food" && marks !== undefined) result.marks = marks;
  else delete result.marks;
  return result;
}

const needText = (text = "") =>
  text.trim().replace(/\[/g, "(").replace(/\]/g, ")").replace(/[\r\n]+/g, " ");

export function requests(input) {
  const result = check(schema.requests, input);

  if (!result.valid) return result;
  return ok(input.map(({ item, dish, amount }) => ({
    item, dish: needText(dish), amount: needText(amount),
  })));
}
