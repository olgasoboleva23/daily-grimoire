import { MARKET_CATEGORIES, THEME_LABELS, UI_LABELS } from "./constants/settings.js";
import { ProjectPrompt } from "./projectPrompt.js";

export class Settings {
  marketCategories = MARKET_CATEGORIES;

  constructor({ difficulties, areas, theme, dishTypes, period, promptStart, promptFinal,
    levels, levelCost }) {
    const names = (THEME_LABELS[theme] ?? UI_LABELS).xp;
    this.startPrompt = new ProjectPrompt(promptStart);
    this.finalPrompt = new ProjectPrompt(promptFinal);
    this.difficulties = difficulties;
    this.areas = areas;
    this.levels = [0, levels.spark, levels.glow, levels.aura, Infinity]
      .map((max, i) => ({ name: names[i], max, cls: `v${i}` }));
    this.levelCost = levelCost;
    this.xpMap = Object.fromEntries(difficulties.map(d => [d.key, d.xp]));
    this.areaMap = Object.fromEntries(areas.map(a => [a.key, a.name]));
    this.areaIcons = Object.fromEntries(areas.map(a => [a.key, a.icon]));
    this.areaColors = Object.fromEntries(areas.map(a => [a.key, a.color]));
    this.dishTypes = dishTypes;
    this.cycle = { period };
    this.theme = theme;
  }

  get labels() { return THEME_LABELS[this.theme] ?? UI_LABELS; }
  get promptStart() { return this.startPrompt.text; }
  get promptFinal() { return this.finalPrompt.text; }
}
