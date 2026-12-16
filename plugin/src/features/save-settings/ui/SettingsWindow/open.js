// Opens Settings from the drawer or the command palette with the current configuration.
import { openWindow } from "#/shared/ui/Window/index.ts";
import { useSettingsStore, SettingsContract } from "#/shared/config/index.js";
import SettingsWindow from "./index.vue";

const settingsStore = useSettingsStore();

export async function openSettings() {
  return openWindow(SettingsWindow, { values: SettingsContract.formValues(settingsStore) });
}
