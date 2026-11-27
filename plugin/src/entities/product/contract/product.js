// The editable fields of an item in the market catalog. Only food products carry marks.
import * as schema from "./product.yaml";
import { check } from "#/shared/lib/check.js";

export const product = input => check(schema.product, input);

export function catalogRecord({ name, type, marks }, current = {}) {
  const result = { ...current, name, type };

  if (type === "food" && marks !== undefined) result.marks = marks;
  else delete result.marks;
  return result;
}

const needText = text =>
  text.replace(/\[/g, "(").replace(/\]/g, ")").replace(/[\r\n]+/g, " ");

export function requests(input) {
  const result = check(schema.requests, input);

  if (!result.valid) return result;
  for (const row of result.value) {
    row.dish = needText(row.dish);
    row.amount = needText(row.amount);
  }

  return result;
}
