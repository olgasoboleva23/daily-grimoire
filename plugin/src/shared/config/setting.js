import isEqual from "lodash/isEqual.js";
import { eq } from "drizzle-orm";
import { Preference } from "../db/preference.js";
import { settings } from "../db/tables.js";
import { storedSettings } from "./contract.js";
import { DishType } from "./dishType.js";

export class Setting extends Preference {
  static table = settings;
  static scope = "settings";

  static readAll(orm) {
    return { dishTypes: DishType.readAll(orm), ...super.readAll(orm) };
  }

  static patch(transaction, changes) {
    const current = this.readAll(transaction);
    const merged = { ...current, ...changes };
    storedSettings(merged);
    if (Array.isArray(changes.dishTypes)) {
      const { dishTypes, ...preferences } = changes;

      if (!isEqual(current.dishTypes, dishTypes)) DishType.replace(transaction, dishTypes);
      // A previously stored non-list override is superseded by the editor's list.
      transaction.delete(settings).where(eq(settings.key, "dishTypes")).run();
      super.patch(transaction, preferences);
    } else super.patch(transaction, changes);
    return merged;
  }
}
