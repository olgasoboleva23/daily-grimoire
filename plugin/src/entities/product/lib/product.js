// Market categories, labels and groups of displayed rows.
import { t as tr } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";

const settingsStore = useSettingsStore();

// the categories, and tr("planning.market.other") for an item without one
export const marketCats = [
  ...settingsStore.marketCategories,
  { label: tr("planning.market.other"), type: "other" },
];

// a type as a category: an unknown one is Other
export const catOf = type => marketCats.some(c => c.type === type) ? type : "other";

// the categories with their rows, in order, the empty ones left out
export const groupByCategory = (list, catOfOne, row) => marketCats
  .map(cat => ({ label: cat.label, rows: list.filter(x => catOfOne(x) === cat.type).map(row) }))
  .filter(g => g.rows.length);
