// The shop's rewards in file order.
import { REWARDS } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

class RewardRepository extends Collection {
  rewardsFrom(json) {
    if (json === null) return null;
    return Object.entries(this.recordsFrom(json)).map(([id, record]) => ({ id, ...record }));
  }
}

export const rewards = new RewardRepository(REWARDS);
