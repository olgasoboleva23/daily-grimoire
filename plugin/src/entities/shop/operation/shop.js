// Manage reward offers and record purchases at the price paid.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import { nextId } from "#/shared/lib/ids.js";
import * as contract from "../contract/shop.js";
import { Purchase } from "../model/purchase.js";
import { rewards } from "../model/repository/rewards.js";
import { purchases } from "../model/repository/purchases.js";

const editorFields = record => [record.name, record.cost];

class ShopOperations extends RecordOperations {
  changedRecordMessage = "the reward changed meanwhile: open its window again";
  missingRecordMessage = "that reward is gone";

  buy = (name, price, date, availableGold = () => Infinity) =>
    this.apply(contract.purchase(name, price, date), purchase => purchases.edit(all => {
      if (Purchase.balance(availableGold(), Object.values(all)) < purchase.price) return null;
      return { ...all, [nextId("p", Object.keys(all))]: purchase };
    }));

  addReward = values => this.add(contract.reward(values), "r");

  saveReward = (id, values, before) => this.change(id,
    () => contract.reward(values),
    (record, value) => ({ ...record, ...value }), { before });

  deleteReward = (id, before) => this.remove(id, ok, { before });
}

export const { addReward, buy, saveReward, deleteReward } =
  new ShopOperations(rewards, editorFields);
