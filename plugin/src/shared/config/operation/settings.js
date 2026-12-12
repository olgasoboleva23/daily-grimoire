import isEqual from "lodash/isEqual.js";
import { DishType } from "../dishType.js";
import { storedSettings } from "../contract.js";
import { Setting } from "../setting.js";

export function readConfig() {
  return { ...Setting.all(), dishTypes: DishType.all() };
}

export function patchConfig({ dishTypes, ...preferences }) {
  const current = readConfig();
  const merged = { ...current, ...preferences };

  if (Array.isArray(dishTypes)) merged.dishTypes = dishTypes;
  storedSettings(merged);
  if (!isEqual(current.dishTypes, merged.dishTypes)) DishType.replace(merged.dishTypes);
  Setting.patch(preferences);
  return merged;
}

export const saveConfig = patch =>
  Setting.transaction(() => patchConfig(patch));
