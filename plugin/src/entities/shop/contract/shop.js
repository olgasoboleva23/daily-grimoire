// Values entered for a reward or a purchase.
import { check } from "#/shared/lib/check.js";
import { amount } from "#/shared/lib/format.js";
import * as schema from "./shop.yaml";

export const purchase = (name, price, date) => check(schema.purchase, { name, price, date });

export function reward(input) {
  const name = input?.name, cost = input?.cost;

  return check(schema.reward, {
    name: typeof name === "string" ? name.trim() : name,
    cost: typeof cost === "string" || typeof cost === "number" ? amount(cost) : cost,
  });
}
