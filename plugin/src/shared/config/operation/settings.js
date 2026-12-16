import { DishType } from "../dishType.js";
import { SettingsContract } from "../contract.js";
import { Setting } from "../setting.js";

class SettingsOperations {
  static readConfig() {
    return { ...Setting.all(), dishTypes: DishType.all() };
  }

  static patchConfig({ dishTypes, ...preferences }) {
    const merged = { ...Setting.all(), ...preferences,
      dishTypes: Array.isArray(dishTypes) ? dishTypes : DishType.all() };

    SettingsContract.stored(merged);
    if (Array.isArray(dishTypes)) DishType.replace(dishTypes);
    Setting.patch(preferences);
    return merged;
  }

  static saveConfig = patch =>
    Setting.transaction(() => SettingsOperations.patchConfig(patch));
}

export const { readConfig, patchConfig, saveConfig } = SettingsOperations;
