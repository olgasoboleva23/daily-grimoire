// Each preference owns its value, including ordered lists and nested options.
import { sql } from "drizzle-orm";

export function readPreferences({ orm }, table) {
  return Object.fromEntries(orm.select().from(table).all()
    .map(({ key, value }) => [key, value]));
}

export function writePreferences({ orm }, table, values) {
  for (const [key, value] of Object.entries(values)) {
    const encoded = value === null ? sql`'null'` : value;

    orm.insert(table).values({ key, value: encoded })
      .onConflictDoUpdate({ target: table.key, set: { value: encoded } }).run();
  }

  return values;
}
