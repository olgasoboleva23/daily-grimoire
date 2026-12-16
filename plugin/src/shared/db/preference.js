// Each kind has its own keys in the shared preferences table.
import { and, eq, sql } from "drizzle-orm";
import { RecordModel } from "../lib/recordModel.js";
import { preferences } from "./tables.js";

export class Preference extends RecordModel {
  static table = preferences;
  static kind;

  static byKey(key) {
    return and(eq(preferences.kind, this.kind), eq(preferences.key, key));
  }

  static all() {
    return this.read(() => {
      const rows = this.select({ key: this.table.key, value: this.table.value })
        .where(eq(preferences.kind, this.kind)).all();

      return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
    });
  }

  static patch(values) {
    return this.write(() => {
      for (const [key, value] of Object.entries(values)) {
        // A JSON null is a saved preference and the column disallows SQL NULL.
        const encoded = value === null ? sql`'null'` : value;
        this.insert().values({ kind: this.kind, key, value: encoded })
          .onConflictDoUpdate({
            target: [preferences.kind, preferences.key], set: { value: encoded },
            setWhere: sql`${preferences.value} IS NOT excluded.value`,
          }).run();
      }

      return values;
    });
  }
}
