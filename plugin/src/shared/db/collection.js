// Access SQLite collections and related tables in the same saved database.
import { database } from "./connection.js";
import { drizzle } from "drizzle-orm/sql-js";

export class Collection {
  static #watchers = new Set();
  static #readerByConnection = new WeakMap();

  static watch({ scope, onChange, onClose }) {
    const connection = database;
    const watcher = { scope, onChange, onClose, pending: Boolean(scope && connection) };
    Collection.#watchers.add(watcher);
    if (watcher.pending) {
      void connection.read(db => {
        if (watcher.pending && connection === database && Collection.#watchers.has(watcher)) {
          watcher.pending = false;
          onChange(Collection.reader(db));
        }
      }).catch(error => console.error(scope, error));
    }

    return () => Collection.#watchers.delete(watcher);
  }

  static publish(reader, scope) {
    const scopes = Array.isArray(scope) ? scope : [scope];

    for (const watcher of Collection.#watchers) {
      if (scope && watcher.scope && !scopes.includes(watcher.scope)) continue;
      watcher.pending = false;
      watcher.onChange(reader, scope);
    }
  }

  static disconnect() {
    for (const watcher of Collection.#watchers) watcher.onClose?.();
  }

  /** @returns {{ orm: ReturnType<typeof drizzle> }} */
  static reader(db) {
    if (!Collection.#readerByConnection.has(db))
      Collection.#readerByConnection.set(db, { orm: drizzle(db) });
    return Collection.#readerByConnection.get(db);
  }

  static read(read) {
    return database.read(db => read(Collection.reader(db)));
  }

  static write(scope, change) {
    return database.write(db => change(Collection.reader(db)), scope);
  }
}
