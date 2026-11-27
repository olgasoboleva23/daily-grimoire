// The shop's purchases in file order.
import { PURCHASES_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

class PurchaseRepository extends Collection {
  purchasesFrom(json) {
    if (json === null) return null;
    return Object.values(this.recordsFrom(json));
  }
}

export const purchases = new PurchaseRepository(PURCHASES_JSON);
