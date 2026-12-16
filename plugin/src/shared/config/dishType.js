// Removing a tab leaves its key and ID available to existing recipes.
import { inArray, isNotNull } from "drizzle-orm";
import { RecordModel } from "../lib/recordModel.js";
import { dish_types } from "../db/tables.js";

export class DishType extends RecordModel {
  static scope = "settings";
  static table = dish_types;

  static all() {
    return this.read(() => DishType.select().where(isNotNull(dish_types.position))
      .orderBy(dish_types.position).all()
      .map(({ id, key, name, extra }) => ({ ...extra, id, key, name })));
  }

  static replace(rows) {
    return this.write(() => {
      const stored = this.select().all();
      const byKey = new Map(stored.map(row => [row.key, row]));
      // Release only moved or removed tabs before assigning their unique positions.
      const released = stored.filter(row => row.position != null
        && rows[row.position]?.key !== row.key);

      if (released.length) this.updateTable().set({ position: null })
        .where(inArray(dish_types.id, released.map(row => row.id))).run();

      // A renamed key reuses or creates its tab. Recipes keep their original key.
      for (const [position, { id: _id, key, name, ...extra }] of rows.entries()) {
        const fields = { name, position, ...(Object.keys(extra).length && { extra }) };
        const current = byKey.get(key);

        if (current) this.updateChanged(current.id, fields, current);
        else this.insert().values({ key, ...fields }).run();
      }

      return true;
    });
  }
}
