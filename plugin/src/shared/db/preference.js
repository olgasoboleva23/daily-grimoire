// The settings, timer and finance tables each store named preferences with JSON values.
import { sql } from "drizzle-orm";
import { DbModel } from "./dbModel.js";

export class Preference extends DbModel {
  static readAll(orm) {
    const rows = orm.select({ key: this.table.key, value: this.table.value })
      .from(this.table).all();

    return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
  }

  static patch(transaction, values) {
    for (const [key, value] of Object.entries(values)) {
      // A JSON null is a saved preference and the column disallows SQL NULL.
      const encoded = value === null ? sql`'null'` : value;
      transaction.insert(this.table).values({ key, value: encoded })
        .onConflictDoUpdate({ target: this.table.key, set: { value: encoded } }).run();
    }

    return values;
  }
}
