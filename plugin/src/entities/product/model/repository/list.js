// Shopping list entries and dated purchases, keyed by list entry ID.
import { MARKET_LIST } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const list = collection(MARKET_LIST);
