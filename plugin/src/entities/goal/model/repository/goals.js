// A goal keeps the key used by tasks even after the goal is removed from the dashboard.
import { and, eq, max } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { goals as table } from "#/shared/db/tables.js";

const active = eq(table.is_deleted, 0);
const byKey = key => eq(table.key, key);

function nextPosition(orm) {
  const { last } = orm.select({ last: max(table.position) }).from(table).get();

  return (last ?? -1) + 1;
}

function fields({ name, days, per_week: perWeek, min, plan, remind }) {
  return { name, days, ...(perWeek !== null && { perWeek }), min, plan, remind };
}

class GoalRepository {
  read(orm) {
    const rows = orm.select().from(table).where(active).orderBy(table.position).all();

    return Object.fromEntries(rows.map(row => [row.key, fields(row)]));
  }

  find(orm, key) {
    const row = orm.select().from(table).where(and(active, byKey(key))).get();

    return row && fields(row);
  }

  get = key => Collection.read(({ orm }) => this.find(orm, key) ?? null);
  all = () => Collection.read(({ orm }) => this.read(orm));

  watch(onChange) {
    return Collection.watch({ scope: "goals", onChange: ({ orm }) => onChange(this.read(orm)),
      onClose: () => onChange(null) });
  }

  save(orm, key, { perWeek, ...record }, creating) {
    const values = { ...record, per_week: perWeek ?? null };

    if (!creating) {
      orm.update(table).set(values).where(and(active, byKey(key))).run();
      return;
    }

    const position = nextPosition(orm);

    // Reusing the key of a deleted goal restores its task links and appends it to the dashboard.
    orm.insert(table).values({ ...values, key, position })
      .onConflictDoUpdate({ target: table.key, set: { ...values, position, is_deleted: 0 } }).run();
  }

  remove = (key, matches) => Collection.write("goals", ({ orm }) => {
    const record = this.find(orm, key);

    if (!record || !matches(record)) return false;
    orm.update(table).set({ is_deleted: 1 }).where(and(active, byKey(key))).run();
    return true;
  });
}

export const goals = new GoalRepository();
