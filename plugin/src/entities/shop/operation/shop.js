import { t } from "#/shared/i18n/index.js";
import { eq, sum } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { rewards, reward_purchases } from "#/shared/db/tables.js";
import { ShopContract } from "../contract/shop.js";
import { Reward } from "../model/reward.js";
import { Purchase } from "../model/purchase.js";

class ShopOperations {
  static #editorFields = record => [record.name, record.cost];

  static buy(name, price, date, availableGold = () => Infinity) {
    const result = ShopContract.purchase(name, price, date);

    if (!result.valid) return say(result.problem);
    return Purchase.transaction(() => {
      const { spent } = Purchase.select({ spent: sum(reward_purchases.price) }).get();

      if (availableGold() - Number(spent) < result.value.price) return false;
      Purchase.insert().values(result.value).run();
      return true;
    });
  }

  static addReward(values) {
    const result = ShopContract.reward(values);

    if (!result.valid) return say(result.problem);
    return Reward.transaction(() =>
      Reward.insert().values(result.value).returning({ id: rewards.id }).get().id);
  }

  static #editReward(id, before, change) {
    return Reward.transaction(() => {
      const reward = Reward.find(id);

      if (!reward) return say(t("widgets.shop.gone"));
      if (!before || !RecordOperations.matches(reward, before, ShopOperations.#editorFields))
        return say(t("widgets.shop.changed"));
      return change();
    });
  }

  static saveReward(id, values, before) {
    return ShopOperations.#editReward(id, before, () => {
      const result = ShopContract.reward(values);

      if (!result.valid) return say(result.problem);
      Reward.updateTable().set(result.value).where(eq(rewards.id, id)).run();
      return true;
    });
  }

  static deleteReward(id, before) {
    return ShopOperations.#editReward(id, before, () => {
      Reward.delete().where(eq(rewards.id, id)).run();
      return true;
    });
  }
}

export const { buy, addReward, saveReward, deleteReward } = ShopOperations;
