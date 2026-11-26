// A reward can be bought with the gold earned by completed tasks.
import { buy } from "#/entities/shop/index.js";
import { earned, taskStore } from "#/entities/task/index.js";
import { todayYmd } from "#/shared/lib/dates.js";

export const logPurchase = (name, price) =>
  buy(name, price, todayYmd(), () => earned(taskStore.tasks));
