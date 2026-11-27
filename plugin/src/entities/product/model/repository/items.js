// Read catalog records by product ID, optionally including archived products.
import { Product } from "../product.js";
import { MARKET_RECORDS } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

export const catalog = new Collection(MARKET_RECORDS);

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

export async function foodProducts(options) {
  const records = await readItems(options);

  return Object.entries(records).map(([id, raw]) => new Product(raw, id)).filter(p => p.isFood)
    .map(p => ({ id: p.id, name: p.name, marks: p.marks, ...(p.deleted && { deleted: true }) }));
}
