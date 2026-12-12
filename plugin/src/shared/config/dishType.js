// Removing a tab leaves its key and ID available to existing recipes.
import { and, eq, isNotNull } from "drizzle-orm";
import { RecordModel } from "../lib/recordModel.js";
import { dish_types } from "../db/tables.js";

export class DishType extends RecordModel {
  static scope = "settings";
  static table = dish_types;

  static all(transaction = undefined) {
    return this.read(orm => orm.select().from(dish_types).where(isNotNull(dish_types.position))
      .orderBy(dish_types.position).all()
      .map(({ id, key, name, extra }) => ({ ...extra, id, key, name })), transaction);
  }

  static replace(transaction, rows) {
    // Releasing the old positions allows two tabs to swap their UNIQUE positions.
    transaction.update(dish_types).set({ position: null })
      .where(isNotNull(dish_types.position)).run();
    for (const [position, { id, key, name, ...extra }] of rows.entries()) {
      const fields = { name, position, ...(Object.keys(extra).length && { extra }) };

      // Changing an existing key creates or reactivates the tab for that key. Recipes keep theirs.
      if (id) {
        const updated = transaction.update(dish_types).set(fields)
          .where(and(eq(dish_types.id, id), eq(dish_types.key, key)))
          .returning({ id: dish_types.id }).get();

        if (updated) continue;
      }

      transaction.insert(dish_types).values({ key, ...fields }).onConflictDoUpdate({
        target: dish_types.key, set: fields,
      }).run();
    }
  }
}
