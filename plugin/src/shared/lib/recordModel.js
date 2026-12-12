// Stored values keep their ID. SQLite models use the active vault connection.
import { markRaw } from "vue";
import { and, eq, sql } from "drizzle-orm";
import { database, observe } from "../db/connection.js";
import { drizzle } from "drizzle-orm/sql-js";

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

  static #ormByConnection = new WeakMap();
  /** @type {ReturnType<typeof drizzle>} */
  static #orm;
  static #writing = false;

  // sql.js runs queries synchronously. Release the connection before vault I/O or UI callbacks.
  static #onConnection(connection, run, writing = false) {
    if (!RecordModel.#ormByConnection.has(connection))
      RecordModel.#ormByConnection.set(connection, drizzle(connection));
    const previous = RecordModel.#orm;
    const wasWriting = RecordModel.#writing;
    RecordModel.#orm = RecordModel.#ormByConnection.get(connection);
    RecordModel.#writing = writing;
    try {
      const value = run();

      if (writing && value instanceof Promise)
        throw new TypeError("Database changes must finish synchronously");
      return value;
    } finally {
      RecordModel.#orm = previous;
      RecordModel.#writing = wasWriting;
    }
  }

  static get select() { return RecordModel.#orm.select.bind(RecordModel.#orm); }
  static get insert() { return RecordModel.#orm.insert.bind(RecordModel.#orm); }
  static get updateTable() { return RecordModel.#orm.update.bind(RecordModel.#orm); }
  static get delete() { return RecordModel.#orm.delete.bind(RecordModel.#orm); }

  static changedRows() { return RecordModel.#orm.get(sql`select changes() as count`).count; }

  static update(id, values, condition = undefined) {
    return this.write(() => Boolean(this.updateTable(this.table).set(values)
      .where(and(eq(this.table.id, id), condition)).returning({ id: this.table.id }).get()));
  }

  static read(query) {
    if (RecordModel.#orm) return query();
    return database.read(connection => RecordModel.#onConnection(connection, query));
  }

  // An individual model write can participate in the enclosing operation's transaction.
  static write(change) {
    return RecordModel.#writing ? change() : this.transaction(change);
  }

  /** @template R @param {() => R} change */
  static transaction(change, scope = this.scope) {
    return database.write(connection => RecordModel.#onConnection(connection, change, true), scope);
  }

  static subscribe(onChange, onClose = undefined) {
    return observe(this.scope, (_, event) => onChange(event), onClose);
  }

  static watch(onChange, onClose = () => onChange(null), select = () => this.all()) {
    return observe(this.scope, onChange, onClose, db => RecordModel.#onConnection(db, select));
  }

  static all() {
    return this.read(() => this.select().from(this.table).orderBy(this.table.id).all());
  }

  static find(id) {
    return this.read(() => this.select().from(this.table).where(eq(this.table.id, id)).get());
  }
}
