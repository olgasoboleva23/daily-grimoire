// A recorded boundary has a stable ID even when its date changes.
import { and, eq } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { Records } from "#/shared/db/records.js";
import { cycle_boundaries as table } from "#/shared/db/tables.js";

class CycleRepository extends Records {
  append(orm, boundary) {
    const exists = orm.select({ id: table.id }).from(table)
      .where(and(eq(table.kind, boundary.kind), eq(table.date, boundary.date))).limit(1).get();

    if (exists) return false;
    orm.insert(table).values(boundary).run();
    return true;
  }

  mark = boundary => Collection.write("cycle", ({ orm }) => this.append(orm, boundary));

  saveDate = (boundary, value, allowed) => Collection.write("cycle", ({ orm }) => {
    const log = orm.select().from(table).orderBy(table.id).all();

    if (!allowed(log)) return false;
    if (!boundary.date) return this.append(orm, value);
    orm.update(table).set({ date: value.date }).where(eq(table.id, boundary.id)).run();
    return true;
  });
}

export const cycles = new CycleRepository(table, "cycle");
