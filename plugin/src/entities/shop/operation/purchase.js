// Append a reward purchase to its log.
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/purchase.js";
import { appendPurchaseLine } from "../model/repository/purchases.js";

export async function appendPurchase(name, price, date) {
  const { valid, problem } = contract.purchase(name, price, date);

  if (!valid) return say(problem);

  await appendPurchaseLine(`- ${date} | ${name} | ${price}`);
  return true;
}
