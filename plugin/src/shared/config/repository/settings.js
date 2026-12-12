import { readPreferences, writePreferences } from "../../db/preferences.js";
import { settings } from "../../db/tables.js";
import { storedSettings } from "../contract.js";

export const readSettings = reader => readPreferences(reader, settings);

export function patchSettings(reader, patch) {
  const merged = { ...readSettings(reader), ...patch };

  storedSettings(merged);
  writePreferences(reader, settings, patch);
  return merged;
}
