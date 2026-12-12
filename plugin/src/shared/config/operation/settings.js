import isEqual from "lodash/isEqual.js";
import { DishType } from "../dishType.js";
import { storedSettings } from "../contract.js";
import { Setting } from "../setting.js";

export function readConfig(orm) {
  return { dishTypes: DishType.readAll(orm), ...Setting.readAll(orm) };
}

export function patchConfig(transaction, changes) {
  const current = readConfig(transaction);
  const merged = { ...current, ...changes };
  storedSettings(merged);
  if (Array.isArray(changes.dishTypes)) {
    const { dishTypes, ...preferences } = changes;

    if (!isEqual(current.dishTypes, dishTypes)) DishType.replace(transaction, dishTypes);
    // A stored non-list override is superseded by the editor's list.
    transaction.delete(Setting.table).where(Setting.byKey("dishTypes")).run();
    Setting.patch(transaction, preferences);
  } else Setting.patch(transaction, changes);
  return merged;
}

export const saveConfig = patch =>
  Setting.transaction(transaction => patchConfig(transaction, patch));
