import { t } from "#/shared/i18n/index.js";
import * as schema from "../settings.yaml";

const themeNames = {
  winx: "Winx", "winx-dark": t("app.defaults.dark"), gothic: "Gothic",
  "heavenly-delusion": "Heavenly Delusion", da2: "Dragon Age 2",
};

export const THEMES = schema.theme.enum.map(value => ({ value, label: themeNames[value] }));

const phaseNames = (...keys) => keys.map(key => t(`app.defaults.${key}`));

export const UI_LABELS = {
  xp: phaseNames("void", "spark", "glow", "aura", "transformation"),
  market: t("app.defaults.celestial"),
};

export const THEME_LABELS = {
  gothic: { xp: phaseNames("lull", "gothicSpark", "flow", "charge", "storm"),
    market: t("app.defaults.market") },
  "heavenly-delusion": { xp: phaseNames("silence", "echo", "signal", "contact", "horizon"),
    market: t("app.defaults.market") },
  da2: { xp: phaseNames("peace", "awakening", "flame", "radiance", "justice"),
    market: t("app.defaults.market") },
};

export const DIFFICULTIES = [
  { label: t("app.defaults.easy"), key: "easy", xp: 5, gold: 2 },
  { label: t("app.defaults.medium"), key: "medium", xp: 10, gold: 5 },
  { label: t("app.defaults.hard"), key: "hard", xp: 20, gold: 10 },
  { label: t("app.defaults.epic"), key: "epic", xp: 50, gold: 25 },
  { label: t("app.defaults.none"), key: "none", xp: 0, gold: 0 },
];

// an area: its key (in the records), icon, title, the Life Areas radar's name, its colour (the
// calendar's stripe and balance bar)
export const AREAS = [
  { key: "body", icon: "🌺", title: t("app.defaults.body"),
    name: t("app.defaults.vitality"), color: "#e8609a" },
  { key: "mind", icon: "🔮", title: t("app.defaults.mind"),
    name: t("app.defaults.knowledge"), color: "#9b6bd6" },
  { key: "wealth", icon: "💎", title: t("app.defaults.wealth"),
    name: t("app.defaults.resources"), color: "#e0a12e" },
  { key: "base", icon: "🏰", title: t("app.defaults.base"),
    name: t("app.defaults.sanctuary"), color: "#4fb59a" },
  { key: "occasions", icon: "🌠", title: t("app.defaults.occasions"),
    name: t("app.defaults.memory"), color: "#f08a5d" },
  { key: "rest", icon: "🌙", title: t("app.defaults.rest"),
    name: t("app.defaults.serenity"), color: "#6aa6e0" },
];

export const DISH_TYPES = [
  { key: "soup", name: t("app.defaults.soups") }, { key: "main", name: t("app.defaults.mains") },
  { key: "dessert", name: t("app.defaults.desserts") },
];

// XP Today's aura: up to `spark` XP a day SPARK, up to `glow` GLOW, up to `aura` AURA, above it
// TRANSFORMATION; a level costs base + (n - 1) × step XP
export const LEVELS = { spark: 10, glow: 20, aura: 30 };

export const LEVEL_COST = { base: 100, step: 25 };

export const MARKET_CATEGORIES = [
  { label: t("app.defaults.harvest"), type: "food" },
  { label: t("app.defaults.bloom"), type: "care" },
  { label: t("app.defaults.familiar"), type: "pet" },
  { label: t("app.defaults.home"), type: "home" },
  { label: t("app.defaults.health"), type: "health" },
];

export const PERIOD = 8;
