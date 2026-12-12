import { Collection } from "#/shared/db/collection.js";
import { readSettings } from "#/shared/config/repository/settings.js";

export const storedConfig = () => Collection.read(readSettings);
