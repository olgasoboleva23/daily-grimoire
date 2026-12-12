// SQL models read the current connection and publish only after the vault save succeeds.
import { eq } from "drizzle-orm";
import { RecordModel } from "../lib/recordModel.js";
import { database, observe } from "./connection.js";
import { ormFor } from "./database.js";

export class DbModel extends RecordModel {
  static table;
  static scope;

  static read(query, transaction = undefined) {
    if (transaction) return query(transaction);
    return database.read(connection => query(ormFor(connection)));
  }

  static transaction(change, scope = this.scope) {
    return database.write(connection => change(ormFor(connection)), scope);
  }

  static subscribe(onChange, onClose = undefined) {
    return observe(this.scope, onChange, onClose);
  }

  static watch(onChange, onClose = () => onChange(null)) {
    return this.subscribe((orm, event) => onChange(this.readAll(orm), event), onClose);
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
