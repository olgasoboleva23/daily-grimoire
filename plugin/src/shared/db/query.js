import { sql } from "drizzle-orm";

// A scalar subquery lets SQLite allocate the position in the same statement as the insert.
export function nextPosition(model, where) {
  const { table } = model;
  const query = model.select({ next: sql`coalesce(max(${table.position}), -1) + 1` })
    .from(table).where(where);

  return sql`(${query})`;
}
