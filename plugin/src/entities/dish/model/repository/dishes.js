// Dish records and reads for the catalog and recipe editor.
import { DISHES } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

export const dishes = new Collection(DISHES);

export async function readDishes({ includeDeleted = false } = {}) {
  const entries = await dishes.entries(record => includeDeleted || !record.deleted);

  return entries.map(([id, record]) => ({ id, record }));
}

export async function readDish(id) {
  const record = await dishes.get(id);

  return record && !record.deleted ? record : null;
}
