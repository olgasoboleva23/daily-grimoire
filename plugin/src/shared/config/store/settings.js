// Open windows share the same reactive configuration across saves and file replacements.
import { Store } from "#/shared/lib/store.js";
import { SettingsContract } from "../contract.js";
import { readConfig } from "../operation/settings.js";
import { Setting } from "../setting.js";
import { MARKET_CATEGORIES, THEME_LABELS, UI_LABELS } from "../constants/settings.js";
import { ProjectPrompt } from "../projectPrompt.js";

class SettingsStore extends Store {
  constructor() { super({ state: SettingsStore.configuration() }); }

  static configuration(values = undefined) {
    const { difficulties, areas, theme, dishTypes, period, promptStart, promptFinal,
      levels, levelCost } = SettingsContract.stored(values);
    const labels = THEME_LABELS[theme] ?? UI_LABELS;
    const startPrompt = new ProjectPrompt(promptStart);
    const finalPrompt = new ProjectPrompt(promptFinal);

    return {
      difficulties, areas, theme, dishTypes, levelCost, labels, startPrompt, finalPrompt,
      promptStart: startPrompt.text, promptFinal: finalPrompt.text, cycle: { period },
      marketCategories: MARKET_CATEGORIES,
      levels: [0, levels.spark, levels.glow, levels.aura, Infinity]
        .map((max, i) => ({ name: labels.xp[i], max, cls: `v${i}` })),
      xpMap: Object.fromEntries(difficulties.map(d => [d.key, d.xp])),
      areaMap: Object.fromEntries(areas.map(a => [a.key, a.name])),
      areaIcons: Object.fromEntries(areas.map(a => [a.key, a.icon])),
      areaColors: Object.fromEntries(areas.map(a => [a.key, a.color])),
    };
  }

  watch() {
    Setting.watch(config => { Object.assign(this.state, config); }, () => this.apply(),
      () => SettingsStore.configuration(readConfig()));
  }

  apply(values = undefined) { Object.assign(this.state, SettingsStore.configuration(values)); }
}

const store = new SettingsStore();
store.watch();

export const useSettingsStore = () => store.state;

export const applyConfig = (values = undefined) => store.apply(values);
