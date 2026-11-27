// Shopping list entries and dated purchases, keyed by list entry ID.
import { MARKET_LIST } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

export const list = new Collection(MARKET_LIST);

export const readList = () => readJson(MARKET_LIST, {});
