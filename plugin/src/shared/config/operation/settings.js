import isEqual from "lodash/isEqual.js";
import { DishType } from "../dishType.js";
import { storedSettings } from "../contract.js";
import { Setting } from "../setting.js";

export function readConfig() {
  return { dishTypes: DishType.all(), ...Setting.all() };
}

export function patchConfig(changes) {
  const current = readConfig();
  const merged = { ...current, ...changes };
  storedSettings(merged);
  if (Array.isArray(changes.dishTypes)) {
    const { dishTypes, ...preferences } = changes;

    if (!isEqual(current.dishTypes, dishTypes)) DishType.replace(dishTypes);
    // A stored non-list override is superseded by the editor's list.
    Setting.delete(Setting.table).where(Setting.byKey("dishTypes")).run();
    Setting.patch(preferences);
  } else Setting.patch(changes);
  return merged;
}

export const saveConfig = patch =>
  Setting.transaction(() => patchConfig(patch));
