// Read catalog records by product ID, optionally including archived products.
import { Product } from "../product.js";
import { MARKET_RECORDS } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

export const catalog = new Collection(MARKET_RECORDS);

const active = record => !record.deleted;

export const activeItems = records =>
  Object.fromEntries(Object.entries(records).filter(([, record]) => active(record)));

export async function readItems({ includeDeleted = false } = {}) {
  return includeDeleted ? catalog.all() : Object.fromEntries(await catalog.entries(active));
}

export async function readMarketItem(id) {
  const record = await catalog.get(id);

  return record && !record.deleted ? record : null;
}

export async function foodProducts(options) {
  const entries = await catalog.entries(options?.includeDeleted ? undefined : active);

  return entries.map(([id, raw]) => new Product(raw, id)).filter(p => p.isFood)
    .map(p => ({ id: p.id, name: p.name, marks: p.marks, ...(p.deleted && { deleted: true }) }));
}
