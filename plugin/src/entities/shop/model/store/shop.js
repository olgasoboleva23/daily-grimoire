import { Store } from "#/shared/lib/store.js";
import { Reward } from "../reward.js";
import { Purchase } from "../purchase.js";

class ShopStore extends Store {
  constructor() { super({ state: { rewards: null, purchases: null } }); }

  watch() {
    Reward.watch(rows => { this.state.rewards = rows; });
    Purchase.watch(rows => { this.state.purchases = rows; });
  }
}

const shop = new ShopStore();
shop.watch();

export const useShopStore = () => shop.state;
