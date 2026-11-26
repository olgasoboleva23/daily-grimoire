// Manage reward offers and record purchases at the price paid.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { fail, ok } from "#/shared/lib/check.js";
import { nextId } from "#/shared/lib/ids.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/shop.js";
import { Purchase } from "../model/purchase.js";
import { rewards } from "../model/repository/rewards.js";
import { purchases } from "../model/repository/purchases.js";

const changed = "the reward changed meanwhile: open its window again";
const sameReward = (record, before) => record.name === before.name && record.cost === before.cost;

class ShopOperations extends RecordOperations {
  missingRecordMessage = "that reward is gone";

  buy = (name, price, date, availableGold = () => Infinity) => {
    const result = contract.purchase(name, price, date);

    if (!result.valid) return say(result.problem);
    return purchases.edit(all => {
      if (Purchase.balance(availableGold(), Object.values(all)) < price) return null;
      return { ...all, [nextId("p", Object.keys(all))]: result.value };
    });
  };

  addReward = values => {
    const result = contract.reward(values);

    return result.valid ? this.repository.add(result.value, "r") : say(result.problem);
  };

  saveReward = (id, values, before) => this.change(id,
    record => sameReward(record, before) ? contract.reward(values) : fail(changed),
    (record, value) => ({ ...record, ...value }));

  deleteReward = (id, before) => this.remove(id,
    record => sameReward(record, before) ? ok(record) : fail(changed));
}

export const { addReward, buy, saveReward, deleteReward } = new ShopOperations(rewards);
