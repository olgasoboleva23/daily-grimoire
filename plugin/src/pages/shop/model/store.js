// Shop page balance and reward affordability, using indexed purchases.
import { Purchase, indexedPurchases, readRewards } from "#/entities/shop/index.js";
import { earned, taskStore } from "#/entities/task/index.js";

export async function loadShop({ dv }) {
  const gold = Purchase.balance(earned(taskStore.tasks), indexedPurchases(dv));
  const items = readRewards(dv);

  return { balance: gold, items: items.map(i => ({ ...i, affordable: gold >= i.cost })) };
}
