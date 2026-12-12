import { Store } from "#/shared/lib/store.js";
import { Reward } from "../reward.js";
import { Purchase } from "../purchase.js";

class ShopStore extends Store {
  watch() {
    Reward.watch(rows => { this.state.rewards = rows; });
    Purchase.watch(rows => { this.state.purchases = rows; });
  }
}

const shop = new ShopStore({ state: { rewards: null, purchases: null } });
shop.watch();

export const shopStore = shop.state;
