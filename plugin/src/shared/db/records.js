// Record repositories share the write queue and refresh only their own subscribers.
import { eq, sql } from "drizzle-orm";
import { Collection } from "./collection.js";

export class Records {
  constructor(table, scope) { this.table = table; this.scope = scope; }

  decode(row) { return row; }
  encode(record) { return record; }

  read(orm, id) {
    const rows = orm.select().from(this.table)
      .where(id === undefined ? undefined : eq(this.table.id, id)).orderBy(sql`rowid`).all();

    return Object.fromEntries(rows.map(({ id: key, ...row }) => [key, this.decode(row)]));
  }

  save(orm, id, record) {
    const fields = this.encode(record);

    orm.insert(this.table).values({ ...fields, id })
      .onConflictDoUpdate({ target: this.table.id, set: fields }).run();
  }

  all = () => Collection.read(({ orm }) => this.read(orm));
  get = id => Collection.read(({ orm }) => Object.values(this.read(orm, id))[0] ?? null);

  watch(onChange) {
    Collection.watch({ scope: this.scope, onChange: ({ orm }) => onChange(this.read(orm)),
      onClose: () => onChange(null) });
  }

  watchRows(onChange, columns) {
    return Collection.watch({ scope: this.scope,
      onChange: ({ orm }) => onChange(orm.select(columns).from(this.table)
        .orderBy(this.table.id).all()),
      onClose: () => onChange(null) });
  }

  add = record => Collection.write(this.scope, ({ orm }) =>
    orm.insert(this.table).values(this.encode(record)).returning({ id: this.table.id }).get().id);

  update = (id, change) => Collection.write(this.scope, ({ orm }) => {
    const row = orm.select().from(this.table).where(eq(this.table.id, id)).get();

    if (!row) return false;
    const { id: key, ...fields } = row;
    const edited = change(this.decode(fields));

    if (!edited) return false;
    orm.update(this.table).set(this.encode(edited)).where(eq(this.table.id, key)).run();
    return true;
  });

  remove = (id, matches = () => true) => Collection.write(this.scope, ({ orm }) => {
    const current = this.read(orm, id);

    if (!Object.hasOwn(current, id) || !matches(current[id])) return false;
    orm.delete(this.table).where(eq(this.table.id, id)).run();
    return true;
  });
}
