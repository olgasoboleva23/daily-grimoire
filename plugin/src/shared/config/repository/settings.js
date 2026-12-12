import isEqual from "lodash/isEqual.js";
import { eq } from "drizzle-orm";
import { readPreferences, writePreferences } from "../../db/preferences.js";
import { settings } from "../../db/tables.js";
import { storedSettings } from "../contract.js";
import { readDishTypes, writeDishTypes } from "./dishTypes.js";

export const readSettings = reader => ({
  dishTypes: readDishTypes(reader), ...readPreferences(reader, settings),
});

export function patchSettings(reader, patch) {
  const current = readSettings(reader);
  const merged = { ...current, ...patch };

  storedSettings(merged);
  if (Array.isArray(patch.dishTypes)) {
    const { dishTypes, ...preferences } = patch;

    if (!isEqual(current.dishTypes, dishTypes)) writeDishTypes(reader, dishTypes);
    // A legacy non-list override used the defaults and is replaced by the editor's list.
    reader.orm.delete(settings).where(eq(settings.key, "dishTypes")).run();
    writePreferences(reader, settings, preferences);
  } else writePreferences(reader, settings, patch);
  return merged;
}
