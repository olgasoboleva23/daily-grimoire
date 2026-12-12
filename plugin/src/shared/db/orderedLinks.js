import { RecordModel } from "#/shared/lib/recordModel.js";
import { eq, inArray, sql } from "drizzle-orm";

// Keep the ID of each retained association, including repeated choices of the same value.
export function writeOrderedLinks(table, owner, ownerId, choice, ids) {
  const rows = RecordModel.select()
    .from(table).where(eq(owner, ownerId)).orderBy(table.position).all();
  const byChoice = new Map();

  for (const row of rows) {
    const key = row[choice.name];

    if (!byChoice.has(key)) byChoice.set(key, []);
    byChoice.get(key).push(row);
  }

  const retained = ids.map(id => byChoice.get(id)?.shift());
  const removed = [...byChoice.values()].flat().map(row => row.id);

  if (removed.length) RecordModel.delete(table).where(inArray(table.id, removed)).run();

  // Free the changing positions before putting rows in their final (unique) slots.
  const moved = retained.filter((row, position) => row && row.position !== position);

  if (moved.length)
    RecordModel.updateTable(table).set({ position: sql`-1 - ${table.id}` })
      .where(inArray(table.id, moved.map(row => row.id))).run();

  for (const [position, id] of ids.entries()) {
    const row = retained[position];

    if (!row)
      RecordModel.insert(table)
        .values({ [owner.name]: ownerId, [choice.name]: id, position }).run();
    else if (row.position !== position)
      RecordModel.updateTable(table).set({ position }).where(eq(table.id, row.id)).run();
  }
}
