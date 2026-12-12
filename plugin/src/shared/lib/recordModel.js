// Stored values keep their ID. SQLite models use the active vault connection.
import { markRaw } from "vue";
import { and, eq } from "drizzle-orm";
import { database, observe } from "../db/connection.js";
import { ormFor } from "../db/database.js";

export class RecordModel {
  #record;
  #id;

  constructor(record, id) {
    markRaw(this);
    this.#record = record;
    this.#id = id;
  }

  get id() { return this.#id; }
  get record() { return this.#record; }
  toJSON() { return this.record; }

  static table;
  static scope;

  static update(id, values, condition = undefined) {
    return this.transaction(orm => Boolean(orm.update(this.table).set(values)
      .where(and(eq(this.table.id, id), condition)).returning({ id: this.table.id }).get()));
  }

  static read(query, transaction = undefined) {
    if (transaction) return query(transaction);
    return database.read(connection => query(ormFor(connection)));
  }

  /** @template R @param {(transaction: ReturnType<typeof ormFor>) => R} change */
  static transaction(change, scope = this.scope) {
    return database.write(connection => change(ormFor(connection)), scope);
  }

  static subscribe(onChange, onClose = undefined) {
    return observe(this.scope, onChange, onClose);
  }

  static watch(onChange, onClose = () => onChange(null), select = orm => this.readAll(orm)) {
    return observe(this.scope, onChange, onClose, select);
  }

  static readAll(orm) {
    return orm.select().from(this.table).orderBy(this.table.id).all();
  }

  static all() { return this.read(orm => this.readAll(orm)); }

  static find(id, transaction = undefined) {
    return this.read(orm => orm.select().from(this.table).where(eq(this.table.id, id)).get(),
      transaction);
  }
}
