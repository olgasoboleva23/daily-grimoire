import { check, parse } from "#/shared/lib/check.js";
import * as schema from "./settings.yaml";
import {
  AREAS, DIFFICULTIES, DISH_TYPES, LEVEL_COST, LEVELS, PERIOD,
} from "./constants/settings.js";
import * as prompts from "./constants/prompts.js";

const normalizeDish = ({ key, name }) => ({
  key: typeof key === "string" ? key.trim().replace(/^#/, "").trim().toLowerCase() : "",
  name: (name ?? "").trim(),
});
const dishType = row => normalizeDish(parse(schema.storedDish, row));

function duplicateKey(keys, label) {
  if (schema.uniqueKeys(keys)) return null;
  // Ajv can report any duplicate. The editor names the first key repeated in display order.
  const key = keys.find((value, index) => keys.indexOf(value) < index);

  return `the ${label} «${key}» is there twice`;
}

function areasProblem(rows) {
  const input = check(schema.areaInputs, rows);

  if (!input.valid) return input.problem;
  const keys = rows.map(row => row.key.trim());

  for (const key of keys) {
    if (!schema.areaKey(key)) return `the key «${key}»: lowercase letters, digits and "-" only`;
  }

  return duplicateKey(keys, "key");
}

function dishesProblem(rows) {
  const input = check(schema.dishInputs, rows);

  if (!input.valid) return input.problem;
  const dishes = rows.map(normalizeDish);

  for (const dish of dishes) {
    if (!schema.dishRow(dish)) return "each dish type needs a key and a name";
    if (!schema.dishKey(dish.key)) return `the dish type key «${dish.key}» is reserved`;
  }

  return duplicateKey(dishes.map(dish => dish.key), "dish type key");
}

function configProblem(values, config) {
  const dishProblem = dishesProblem(values.dishTypes);

  if (dishProblem) return dishProblem;
  const thresholds = check(schema.thresholds, values);

  if (!thresholds.valid) {
    if (schema.thresholds.errors[0].keyword === "exclusiveMinimum")
      return `XP Today: ${config.levels.slice(1, 4).map(l => l.name).join(" < ")}`;
    return thresholds.problem;
  }

  return check(schema.costBase, values.base).problem ?? check(schema.costStep, values.step).problem
    ?? null;
}

const AREA = ["key", "icon", "title", "name", "color"];
const pick = a => Object.fromEntries(AREA.map(k => [k, a[k] ?? null]));

// the window's starting values from `config` (shared/config): the difficulties (a table: key,
// label, xp, gold), the areas (each with `was`, its key now, and ☑ apply on), XP Today's
// thresholds, the level cost
export function settingsValues(config) {
  const [, spark, glow, aura] = config.levels.map(l => l.max);

  return {
    theme: config.theme,
    dishTypes: config.dishTypes.map(t => ({ ...t })),
    difficulties: config.difficulties.map(({ key, label, xp, gold }) => ({ key, label, xp, gold })),
    areas: config.areas.map(a => ({ ...pick(a), was: a.key, apply: true })),
    spark, glow, aura, base: config.levelCost.base, step: config.levelCost.step,
  };
}

// the values as config.json
export const toConfig = v => ({
  theme: v.theme,
  dishTypes: v.dishTypes.map(dishType),
  difficulties: Object.fromEntries(v.difficulties.map(d =>
    [d.key, { xp: d.key === "none" ? 0 : d.xp, gold: d.gold }])),
  areas: v.areas.map(a => ({ ...pick(a), key: a.key.trim() })),
  levels: { spark: v.spark, glow: v.glow, aura: v.aura },
  levelCost: { base: v.base, step: v.step },
});

// why the values can't be saved, null when they can: an area taken off that still has tasks, a key
// that isn't lowercase letters, digits and "-", one key twice, XP Today's thresholds out of order
export function settingsProblem(v, records, config) {
  const invalidKey = areasProblem(v.areas);

  if (invalidKey) return invalidKey;
  const kept = new Set(v.areas.map(a => a.was));
  const recs = [...records.values()];

  for (const a of config.areas.filter(a => !kept.has(a.key))) {
    const n = recs.filter(r => r.area === a.key).length;

    if (n) return `«${a.title}» has ${n} tasks: move them to another area first`;
  }

  return configProblem(v, config);
}

// Read the overrides supported by older config files, falling back per field.
const read = (validator, value, fallback) => validator(value) ? value : fallback;
const readPrompt = (value, fallback) =>
  read(schema.prompt, typeof value === "string" ? value.trim() : value, fallback);

export function storedSettings(json = {}) {
  const difficulties = DIFFICULTIES.map(d => ({
    ...d, xp: d.key === "none" ? 0 : read(schema.finite, json.difficulties?.[d.key]?.xp, d.xp),
    gold: read(schema.finite, json.difficulties?.[d.key]?.gold, d.gold),
  }));
  const rows = Array.isArray(json.areas) && json.areas.length ? json.areas : AREAS;
  const areas = rows.map(a => ({
    key: String(a.key), icon: a.icon ?? "✦", title: a.title ?? String(a.key),
    name: a.name ?? a.title, color: a.color ?? null, label: `${a.icon ?? "✦"} ${a.title ?? a.key}`,
  }));

  return {
    difficulties, areas, theme: read(schema.theme, json.theme, "winx"),
    dishTypes: (Array.isArray(json.dishTypes) ? json.dishTypes : DISH_TYPES).map(dishType),
    period: read(schema.finite, json.cycle?.period, PERIOD),
    promptStart: readPrompt(json.promptStart, prompts.start),
    promptFinal: readPrompt(json.promptFinal, prompts.final),
    levels: Object.fromEntries(Object.entries(LEVELS).map(([k, n]) =>
      [k, read(schema.finite, json.levels?.[k], n)])),
    levelCost: {
      base: read(schema.costBase, json.levelCost?.base, LEVEL_COST.base),
      step: read(schema.costStep, json.levelCost?.step, LEVEL_COST.step),
    },
  };
}
