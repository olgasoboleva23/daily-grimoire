// Access SQLite collections and related tables in the same saved database.
import { database } from "./connection.js";
import { drizzle } from "drizzle-orm/sql-js";

export class Collection {
  static #watchers = new Set();

  static watch({ scope, onChange, onClose }) {
    Collection.#watchers.add({ scope, onChange, onClose });
  }

  static publish(reader, scope) {
    const scopes = Array.isArray(scope) ? scope : [scope];

    for (const watcher of Collection.#watchers)
      if (!scope || scopes.includes(watcher.scope)) watcher.onChange(reader, scope);
  }

  static disconnect() {
    for (const watcher of Collection.#watchers) watcher.onClose?.();
  }

  static reader(db) { return { orm: drizzle(db) }; }

  static read(read) {
    return database.read(db => read(Collection.reader(db)));
  }

  static write(scope, change) {
    return database.write(db => change(Collection.reader(db)), scope);
  }
}
