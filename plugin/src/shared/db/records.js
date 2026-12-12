// Record repositories share the write queue and refresh only their own subscribers.
import { eq, sql } from "drizzle-orm";
import { Collection } from "./collection.js";
import { nextRecordId } from "./query.js";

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

  add = (record, prefix) => Collection.write(this.scope, ({ orm }) => {
    const id = nextRecordId(orm, this.table, prefix);

    this.save(orm, id, record);
    return id;
  });

  update = (id, change) => Collection.write(this.scope, ({ orm }) => {
    const current = this.read(orm, id);
    const next = Object.hasOwn(current, id) && change(current[id]);

    if (!next) return false;
    this.save(orm, id, next, current[id]);
    return true;
  });

  remove = (id, matches = () => true) => Collection.write(this.scope, ({ orm }) => {
    const current = this.read(orm, id);

    if (!Object.hasOwn(current, id) || !matches(current[id])) return false;
    orm.delete(this.table).where(eq(this.table.id, id)).run();
    return true;
  });

  // Multi-record operations can edit their input in place. Persist only changed records.
  edit = change => Collection.write(this.scope, ({ orm }) => {
    const original = this.read(orm);
    const next = change(structuredClone(original));

    if (!next) return false;
    for (const id of Object.keys(original)) {
      if (!Object.hasOwn(next, id)) orm.delete(this.table).where(eq(this.table.id, id)).run();
    }
    for (const [id, record] of Object.entries(next)) {
      if (JSON.stringify(record) !== JSON.stringify(original[id])) this.save(orm, id, record, original[id]);
    }

    return true;
  });
}
