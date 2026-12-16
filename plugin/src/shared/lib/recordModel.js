// Stored values keep their ID. SQLite models use the active vault connection.
import isEqual from "lodash/isEqual.js";
import omitBy from "lodash/omitBy.js";
import { Model } from "./model.js";
import { and, eq, sql } from "drizzle-orm";
import { database, observe } from "../db/connection.js";
import { drizzle } from "drizzle-orm/sql-js";

export class RecordModel extends Model {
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

  /** @template {import("drizzle-orm/sqlite-core").SelectedFields} Fields @param {Fields} fields */
  static select(fields = undefined) {
    return RecordModel.#orm.select(fields).from(this.table);
  }

  static insert() { return RecordModel.#orm.insert(this.table); }
  static updateTable() { return RecordModel.#orm.update(this.table); }
  static delete() { return RecordModel.#orm.delete(this.table); }

  static changedRows() { return RecordModel.#orm.get(sql`select changes() as count`).count; }

  /** @param {import("drizzle-orm").SQL} [condition] */
  static update(id, values, condition) {
    return this.write(() => Boolean(this.updateTable().set(values)
      .where(and(eq(this.table.id, id), condition)).returning({ id: this.table.id }).get()));
  }

  // Use the row already read in this transaction to narrow a form submission.
  static updateChanged(id, values, current) {
    const changes = omitBy(values, (value, key) => isEqual(value, current[key]));

    return !Object.keys(changes).length || this.update(id, changes);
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
    return this.read(() => this.select().orderBy(this.table.id).all());
  }

  static find(id) {
    return this.read(() => this.select().where(eq(this.table.id, id)).get());
  }
}
