// Read catalog records by product ID, optionally including archived products.
import { MARKET_RECORDS } from "#/shared/config/index.js";
import { collection, readJson } from "#/shared/vault/index.js";

export const catalog = collection(MARKET_RECORDS);

export const activeItems = records =>
  Object.fromEntries(Object.entries(records).filter(([, record]) => !record.deleted));

export async function readItems({ includeDeleted = false } = {}) {
  const records = await readJson(MARKET_RECORDS, {});

  return includeDeleted ? records : activeItems(records);
}

export async function readMarketItem(id) {
  const record = (await readItems({ includeDeleted: true }))[id];

  return record && !record.deleted ? record : null;
}
