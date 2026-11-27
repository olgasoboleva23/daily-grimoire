// Dish records and reads for the catalog and recipe editor.
import { DISHES } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

export const dishes = new Collection(DISHES);

export async function readDishes({ includeDeleted = false } = {}) {
  return Object.entries(await readJson(DISHES, {}))
    .filter(([, r]) => includeDeleted || !r.deleted)
    .map(([id, record]) => ({ id, record }));
}

export async function readDish(id) {
  const record = (await readJson(DISHES, {}))[id];

  return record && !record.deleted ? record : null;
}
