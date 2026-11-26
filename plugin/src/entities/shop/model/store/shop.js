// Shop rewards and purchase history in file order.
import { ref } from "vue";
import { rewards } from "../repository/rewards.js";
import { purchases } from "../repository/purchases.js";

export const shopStore = {
  version: ref(0),
  get rewards() { return rewards.records; },
  get purchases() { return purchases.records; },
  putRewards(json) {
    rewards.load(json);
    this.version.value++;
  },
  putPurchases(json) {
    purchases.load(json);
    this.version.value++;
  },
};
