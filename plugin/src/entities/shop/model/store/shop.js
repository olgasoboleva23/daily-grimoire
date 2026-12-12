// Reward offers and completed purchases follow their own database writes.
import { Store } from "#/shared/lib/store.js";
import { rewards } from "../repository/rewards.js";
import { purchases } from "../repository/purchases.js";

class RewardStore extends Store {
  constructor({ repository }) {
    super({ state: { rewards: null } });
    repository.watch(records => {
      this.state.rewards = records === null ? null : Object.entries(records).map(([id, record]) => ({ id, ...record }));
    });
  }
}

const rewardStore = new RewardStore({ repository: rewards });

export const useRewardStore = () => rewardStore.state;

class PurchaseStore extends Store {
  constructor({ repository }) {
    super({ state: { purchases: null } });
    repository.watch(records => {
      this.state.purchases = records === null ? null : Object.values(records);
    });
  }
}

const purchaseStore = new PurchaseStore({ repository: purchases });

export const usePurchaseStore = () => purchaseStore.state;
