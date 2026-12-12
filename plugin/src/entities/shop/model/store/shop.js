// Reward offers and completed purchases follow their own database writes.
import { Store } from "#/shared/lib/store.js";
import { rewards } from "../repository/rewards.js";
import { purchases } from "../repository/purchases.js";

class RewardStore extends Store {
  constructor({ repository }) {
    super({ state: { rewards: null } });
    repository.watchRows(rows => { this.state.rewards = rows; });
  }
}

const rewardStore = new RewardStore({ repository: rewards });

export const useRewardStore = () => rewardStore.state;

class PurchaseStore extends Store {
  constructor({ repository }) {
    super({ state: { purchases: null } });
    repository.watchRows(rows => { this.state.purchases = rows; });
  }
}

const purchaseStore = new PurchaseStore({ repository: purchases });

export const usePurchaseStore = () => purchaseStore.state;
