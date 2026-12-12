import { readPreferences } from "#/shared/db/preferences.js";
import { finance_rules } from "#/shared/db/tables.js";

export const readRules = reader => readPreferences(reader, finance_rules);
