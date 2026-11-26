// Valid keys, dish types and progression values for the saved settings.
export const dishType = ({ key, name }) => ({
  key: typeof key === "string" ? key.trim().replace(/^#/, "").trim().toLowerCase() : "",
  name: name?.trim() ?? "",
});

const KEY = /^[a-z0-9-]+$/;

export function areaKeyProblem(v) {
  const keys = v.areas.map(a => (a.key ?? "").trim());
  const bad = keys.find(k => !KEY.test(k));
  const twice = keys.find((k, i) => keys.indexOf(k) !== i);

  if (bad !== undefined) return `the key «${bad}»: lowercase letters, digits and "-" only`;
  if (twice) return `the key «${twice}» is there twice`;
  return null;
}

export function configProblem(v, config) {
  const seen = new Set();

  for (const row of v.dishTypes) {
    const { key, name } = dishType(row);

    if (!key || !name) return "each dish type needs a key and a name";
    if (key === "all" || key === "other") return `the dish type key «${key}» is reserved`;
    if (seen.has(key)) return `the dish type key «${key}» is there twice`;
    seen.add(key);
  }

  if (!(v.spark < v.glow && v.glow < v.aura))
    return `XP Today: ${config.levels.slice(1, 4).map(l => l.name).join(" < ")}`;
  if (!Number.isFinite(v.base) || v.base <= 0)
    return "the first level must cost a finite number greater than zero";
  if (!Number.isFinite(v.step) || v.step < 0)
    return "the level increase must be a finite number, zero or more";
  return null;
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
  const problem = areaKeyProblem(v);

  if (problem) return problem;
  const kept = new Set(v.areas.map(a => a.was));
  const recs = [...records.values()];

  for (const a of config.areas.filter(a => !kept.has(a.key))) {
    const n = recs.filter(r => r.area === a.key).length;

    if (n) return `«${a.title}» has ${n} tasks: move them to another area first`;
  }

  return configProblem(v, config);
}
