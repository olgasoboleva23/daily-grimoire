import * as schema from "../settings.yaml";

const themeNames = {
  winx: "Winx", "winx-dark": "Winx dark", gothic: "Gothic",
  "heavenly-delusion": "Heavenly Delusion", da2: "Dragon Age 2",
};

export const THEMES = schema.theme.enum.map(value => ({ value, label: themeNames[value] }));

export const UI_LABELS = {
  xp: ["VOID", "SPARK", "GLOW", "AURA", "TRANSFORMATION"], market: "Celestial",
};

export const THEME_LABELS = {
  gothic: { xp: ["Затишье", "Искра", "Поток", "Разряд", "Буря"], market: "Market" },
  "heavenly-delusion": { xp: ["Тишина", "Эхо", "Сигнал", "Контакт", "Горизонт"], market: "Market" },
  da2: { xp: ["Покой", "Пробуждение", "Пламя", "Сияние", "Справедливость"], market: "Market" },
};

export const DIFFICULTIES = [
  { label: "⭐ Easy", key: "easy", xp: 5, gold: 2 },
  { label: "⭐⭐ Medium", key: "medium", xp: 10, gold: 5 },
  { label: "⭐⭐⭐ Hard", key: "hard", xp: 20, gold: 10 },
  { label: "⭐⭐⭐⭐ Epic", key: "epic", xp: 50, gold: 25 },
  { label: "No XP", key: "none", xp: 0, gold: 0 },
];

// an area: its key (in the records), icon, title, the Life Areas radar's name, its colour (the
// calendar's stripe and balance bar)
export const AREAS = [
  { key: "body", icon: "🌺", title: "Body", name: "Vitality", color: "#e8609a" },
  { key: "mind", icon: "🔮", title: "Mind", name: "Knowledge", color: "#9b6bd6" },
  { key: "wealth", icon: "💎", title: "Wealth", name: "Resources", color: "#e0a12e" },
  { key: "base", icon: "🏰", title: "Base", name: "Sanctuary", color: "#4fb59a" },
  { key: "occasions", icon: "🌠", title: "Occasions", name: "Memory", color: "#f08a5d" },
  { key: "rest", icon: "🌙", title: "Rest", name: "Serenity", color: "#6aa6e0" },
];

export const DISH_TYPES = [
  { key: "soup", name: "Soups" }, { key: "main", name: "Mains" },
  { key: "dessert", name: "Desserts" },
];

// XP Today's aura: up to `spark` XP a day SPARK, up to `glow` GLOW, up to `aura` AURA, above it
// TRANSFORMATION; a level costs base + (n - 1) × step XP
export const LEVELS = { spark: 10, glow: 20, aura: 30 };

export const LEVEL_COST = { base: 100, step: 25 };

export const MARKET_CATEGORIES = [
  { label: "🌿 Harvest", type: "food" },
  { label: "🌸 Bloom", type: "care" },
  { label: "🐾 Familiar", type: "pet" },
  { label: "🏰 Sanctuary", type: "home" },
  { label: "✨ Vitality", type: "health" },
];

export const PERIOD = 8;
