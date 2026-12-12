// Saved settings, vault paths and the page catalogue.
export { useSettingsStore, applyConfig } from "./store/settings.js";

export { saveConfig, patchConfig } from "./operation/settings.js";

export { Setting } from "./setting.js";

export { THEMES } from "./constants/settings.js";

export * from "./contract.js";

export * from "./paths.js";

export * from "./name.js";

export * from "./pages.js";
