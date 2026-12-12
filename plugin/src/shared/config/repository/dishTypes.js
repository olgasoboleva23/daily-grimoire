// A removed type keeps its ID so existing recipes retain their original key.
import { isNotNull } from "drizzle-orm";
import { dish_types as types } from "../../db/tables.js";

export function readDishTypes({ orm }) {
  return orm.select().from(types).where(isNotNull(types.position)).orderBy(types.position).all()
    .map(({ key, name, extra }) => ({ key, name, ...extra }));
}

export function writeDishTypes({ orm }, rows) {
  // Clear old positions first: reordering two tabs can swap their UNIQUE positions.
  orm.update(types).set({ position: null }).where(isNotNull(types.position)).run();
  for (const [position, { key, name, ...extra }] of rows.entries()) {
    const fields = { name, position };

    if (Object.keys(extra).length) fields.extra = extra;
    orm.insert(types).values({ key, ...fields }).onConflictDoUpdate({
      target: types.key, set: fields,
    }).run();
  }
}
