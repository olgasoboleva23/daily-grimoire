import { t } from "#/shared/i18n/index.js";
import { connectDatabase, disconnectModels, preparePublication } from "#/shared/db/connection.js";
import schema from "./schema.sql";

const SCHEMA_VERSION = 11;
const version = db => db.exec("PRAGMA user_version")[0].values[0][0];

export function startDatabase(plugin) {
  return connectDatabase(plugin, {
    initialize(db, fresh) {
      if (!fresh) return false;
      db.run(schema);
      return true;
    },
    prepare(db, scope, kind) {
      if (kind !== "saved" && version(db) !== SCHEMA_VERSION)
        throw new Error(t("app.db.version"));
      return preparePublication(db, scope, kind);
    },
    onClose: disconnectModels,
  });
}
