// TODO: remove this reader shape once the remaining SQL callers and fixtures use model queries.
import { observe, database } from "./connection.js";
import { ormFor } from "./database.js";

export class Collection {
  static watch({ scope, onChange, onClose }) {
    return observe(scope, (orm, event) => onChange({ orm }, event.scope), onClose, Boolean(scope));
  }

  static read(query) {
    return database.read(connection => query({ orm: ormFor(connection) }));
  }

  static write(scope, change) {
    return database.write(connection => change({ orm: ormFor(connection) }), scope);
  }
}
