import { Store } from "#/shared/lib/store.js";
import { Reward } from "../reward.js";
import { Purchase } from "../purchase.js";

const shop = new Store({ state: { rewards: null, purchases: null } });
Reward.watch(rows => { shop.state.rewards = rows; });
Purchase.watch(rows => { shop.state.purchases = rows; });

export const useRewardStore = () => shop.state;
export const usePurchaseStore = () => shop.state;
