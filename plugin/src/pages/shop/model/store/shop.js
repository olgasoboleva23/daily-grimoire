// Current rewards and their affordability at the shop balance.
import { Purchase, shopStore } from "#/entities/shop/index.js";
import { Task, taskStore } from "#/entities/task/index.js";

export function loadShop() {
  const balance = Purchase.balance(Task.earned(taskStore.tasks), shopStore.purchases.values());
  const items = [...shopStore.rewards].map(([id, record]) =>
    ({ id, ...record, affordable: balance >= record.cost }));

  return { balance, items };
}
