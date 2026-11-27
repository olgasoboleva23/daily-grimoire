// Reward offers and completed purchases each follow their own vault file.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { rewards } from "../repository/rewards.js";
import { purchases } from "../repository/purchases.js";

class RewardStore extends Store {
  constructor({ repository }) {
    super({ state: { rewards: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => {
        this.state.rewards = repository.rewardsFrom(json);
      },
    });
  }
}

const rewardStore = new RewardStore({ repository: rewards });

export const useRewardStore = () => rewardStore.state;

class PurchaseStore extends Store {
  constructor({ repository }) {
    super({ state: { purchases: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => {
        this.state.purchases = repository.purchasesFrom(json);
      },
    });
  }
}

const purchaseStore = new PurchaseStore({ repository: purchases });

export const usePurchaseStore = () => purchaseStore.state;
