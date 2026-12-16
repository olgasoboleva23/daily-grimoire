import isEqual from "lodash/isEqual.js";
import { DishType } from "../dishType.js";
import { SettingsContract } from "../contract.js";
import { Setting } from "../setting.js";

class SettingsOperations {
  static readConfig() {
    return { ...Setting.all(), dishTypes: DishType.all() };
  }

  static patchConfig({ dishTypes, ...preferences }) {
    const current = SettingsOperations.readConfig();
    const merged = { ...current, ...preferences };

    if (Array.isArray(dishTypes)) merged.dishTypes = dishTypes;
    SettingsContract.stored(merged);
    if (!isEqual(current.dishTypes, merged.dishTypes)) DishType.replace(merged.dishTypes);
    Setting.patch(preferences);
    return merged;
  }

  static saveConfig = patch =>
    Setting.transaction(() => SettingsOperations.patchConfig(patch));
}

export const { readConfig, patchConfig, saveConfig } = SettingsOperations;
