// Removing a tab leaves its key and ID available to existing recipes.
import { and, eq, isNotNull } from "drizzle-orm";
import { RecordModel } from "../lib/recordModel.js";
import { dish_types } from "../db/tables.js";

export class DishType extends RecordModel {
  static scope = "settings";
  static table = dish_types;

  static all() {
    return this.read(() => DishType.select().from(dish_types).where(isNotNull(dish_types.position))
      .orderBy(dish_types.position).all()
      .map(({ id, key, name, extra }) => ({ ...extra, id, key, name })));
  }

  static replace(rows) {
    return this.write(() => {
      // Releasing the old positions allows two tabs to swap their UNIQUE positions.
      DishType.updateTable(dish_types).set({ position: null })
        .where(isNotNull(dish_types.position)).run();
      for (const [position, { id, key, name, ...extra }] of rows.entries()) {
        const fields = { name, position, ...(Object.keys(extra).length && { extra }) };

        // Renaming a key reuses or creates its tab. Recipes keep their original key.
        if (id) {
          const updated = DishType.updateTable(dish_types).set(fields)
            .where(and(eq(dish_types.id, id), eq(dish_types.key, key)))
            .returning({ id: dish_types.id }).get();

          if (updated) continue;
        }

        DishType.insert(dish_types).values({ key, ...fields }).onConflictDoUpdate({
          target: dish_types.key, set: fields,
        }).run();
      }

      return true;
    });
  }
}
