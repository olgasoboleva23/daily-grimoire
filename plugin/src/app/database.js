import { connectDatabase } from "#/shared/db/connection.js";
import { Collection } from "#/shared/db/collection.js";
import schema from "./schema.sql";

const SCHEMA_VERSION = 8;
const version = db => db.exec("PRAGMA user_version")[0].values[0][0];

export function startDatabase(plugin) {
  return connectDatabase(plugin, {
    initialize(db, fresh) {
      if (!fresh) return false;
      db.run(schema);
      return true;
    },
    publish(db, scope) {
      if (!scope && version(db) !== SCHEMA_VERSION)
        throw new Error("Unknown SQLite database version");
      Collection.publish(Collection.reader(db), scope);
    },
    onClose: () => Collection.disconnect(),
  });
}
