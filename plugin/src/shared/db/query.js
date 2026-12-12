import { RecordModel } from "#/shared/lib/recordModel.js";
import { sql } from "drizzle-orm";

// A scalar subquery lets SQLite allocate the position in the same statement as the insert.
export function nextPosition(table, where) {
  const query = RecordModel.select({ next: sql`coalesce(max(${table.position}), -1) + 1` })
    .from(table).where(where);

  return sql`(${query})`;
}
