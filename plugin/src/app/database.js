import { connectDatabase, disconnectModels, publishDatabase } from "#/shared/db/connection.js";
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
    publish(db, scope, kind) {
      if (kind !== "saved" && version(db) !== SCHEMA_VERSION)
        throw new Error("Unknown SQLite database version");
      publishDatabase(db, scope, kind);
    },
    onClose: disconnectModels,
  });
}
