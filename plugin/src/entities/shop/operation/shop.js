import { eq, sum } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { rewards, reward_purchases } from "#/shared/db/tables.js";
import * as contract from "../contract/shop.js";
import { Reward } from "../model/reward.js";
import { Purchase } from "../model/purchase.js";

const editorFields = record => [record.name, record.cost];

export function buy(name, price, date, availableGold = () => Infinity) {
  const result = contract.purchase(name, price, date);

  if (!result.valid) return say(result.problem);
  return Purchase.transaction(() => {
    const { spent } = Purchase.select({ spent: sum(reward_purchases.price) })
      .from(reward_purchases).get();

    if (availableGold() - Number(spent) < result.value.price) return false;
    Purchase.insert(reward_purchases).values(result.value).run();
    return true;
  });
}

export function addReward(values) {
  const result = contract.reward(values);

  if (!result.valid) return say(result.problem);
  return Reward.transaction(() =>
    Reward.insert(rewards).values(result.value).returning({ id: rewards.id }).get().id);
}

function editReward(id, before, change) {
  return Reward.transaction(() => {
    const reward = Reward.find(id);

    if (!reward) return say("that reward is gone");
    if (!before || !RecordOperations.matches(reward, before, editorFields))
      return say("the reward changed meanwhile: open its window again");
    return change();
  });
}

export function saveReward(id, values, before) {
  return editReward(id, before, () => {
    const result = contract.reward(values);

    if (!result.valid) return say(result.problem);
    Reward.updateTable(rewards).set(result.value).where(eq(rewards.id, id)).run();
    return true;
  });
}

export function deleteReward(id, before) {
  return editReward(id, before, () => {
    Reward.delete(rewards).where(eq(rewards.id, id)).run();
    return true;
  });
}
