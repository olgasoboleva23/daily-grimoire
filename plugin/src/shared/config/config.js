// Application settings and defaults, applied in place so open views stay up to date.
import { shallowReactive } from "vue";
import { storedSettings } from "./contract.js";
import { MARKET_CATEGORIES, THEMES, THEME_LABELS, UI_LABELS } from "./constants/settings.js";
import { CONFIG } from "./paths.js";
import { editJson, serial } from "#/shared/vault/index.js";
import * as prompts from "./promptDefaults.js";

// Areas, difficulties, XP and gold, levels, market categories: the numbers the widgets share.
// The defaults are below; 00 System/Data/config.json (the ⚙ Settings window) overrides the
// difficulties' XP and gold, the areas, XP Today's thresholds and the level cost: applyConfig,
// called by the task store whenever the file is read. A task's record names its difficulty and
// area by `key`.
export { THEMES };

export const themeLabels = theme => THEME_LABELS[theme] ?? UI_LABELS;

// filled by applyConfig below
const config = {
  promptStart: prompts.start, promptFinal: prompts.final,
  theme: "winx", difficulties: [], areas: [], levels: [], levelCost: { base: 0, step: 0 },
  xpMap: {}, areaMap: {}, areaIcons: {}, areaColors: {},
  dishTypes: shallowReactive([]), cycle: shallowReactive({ period: 8 }),
  marketCategories: MARKET_CATEGORIES,
};

export function applyConfig(json = {}) {
  const values = storedSettings(json);
  const names = themeLabels(values.theme).xp;

  config.dishTypes.splice(0, config.dishTypes.length, ...values.dishTypes);
  config.cycle.period = values.period;
  config.promptStart = values.promptStart;
  config.promptFinal = values.promptFinal;
  config.theme = values.theme;
  config.difficulties = values.difficulties;
  config.areas = values.areas;
  config.levels = [0, values.levels.spark, values.levels.glow, values.levels.aura, Infinity]
    .map((max, i) => ({ name: names[i], max, cls: `v${i}` }));
  config.levelCost = values.levelCost;
  config.xpMap = Object.fromEntries(config.difficulties.map(x => [x.key, x.xp]));
  config.areaMap = Object.fromEntries(config.areas.map(a => [a.key, a.name]));
  config.areaIcons = Object.fromEntries(config.areas.map(a => [a.key, a.icon]));
  config.areaColors = Object.fromEntries(config.areas.map(a => [a.key, a.color]));
}

applyConfig();

// Merge with the current file. The settings operation applies the result after the write succeeds.
export const writeSettings = serial();

export async function saveConfig(json) {
  let merged;

  await editJson(CONFIG, current => (merged = { ...current, ...json }));
  return merged;
}

export default config;
