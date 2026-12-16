// Values entered for a reward or a purchase.
import { check } from "#/shared/lib/check.js";
import { amount } from "#/shared/lib/format.js";
import * as schema from "./shop.yaml";

export class ShopContract {
  static purchase(name, price, date) {
    return check(schema.purchase, { name, price, date });
  }

  static reward(input) {
    const cost = input?.cost;

    return check(schema.reward, {
      ...input,
      cost: typeof cost === "string" || typeof cost === "number" ? amount(cost) : cost,
    });
  }
}
