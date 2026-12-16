import { t } from "#/shared/i18n/index.js";
import { check, fail, ok, parse } from "#/shared/lib/check.js";
import * as schema from "./settings.yaml";
import {
  AREAS, DIFFICULTIES, DISH_TYPES, LEVEL_COST, LEVELS, PERIOD,
} from "./constants/settings.js";
import * as prompts from "./constants/prompts.js";

export class SettingsContract {
  static #normalizeDish(dish) {
    dish.key = typeof dish.key === "string" ? dish.key.replace(/^#\s*/, "") : "";
    dish.name ??= "";
    return dish;
  }

  static #dishType = row => this.#normalizeDish(parse(schema.storedDish, row));

  static #duplicateKey(keys, message) {
    if (schema.uniqueKeys(keys)) return null;
    // Ajv can report any duplicate. The editor names the first key repeated in display order.
    const key = keys.find((value, index) => keys.indexOf(value) < index);

    return t(message, { key });
  }

  static #validateAreas(rows) {
    const input = check(schema.areaInputs, rows);

    if (!input.valid) return input;
    const keys = input.value.map(row => row.key);

    for (const key of keys) {
      if (!schema.areaKey(key)) return fail(t("app.settings.keyFormat", { key }));
    }

    const problem = this.#duplicateKey(keys, "app.settings.duplicateKey");

    return problem ? fail(problem) : input;
  }

  static #dishes(rows) {
    const input = check(schema.dishInputs, rows);

    if (!input.valid) return input;
    const dishes = input.value.map(this.#normalizeDish);

    for (const dish of dishes) {
      if (!schema.dishRow(dish)) return fail(t("app.settings.typeFields"));
      if (!schema.dishKey(dish.key)) return fail(t("app.settings.reserved", { key: dish.key }));
    }

    const problem = this.#duplicateKey(dishes.map(dish => dish.key), "app.settings.duplicateType");

    return problem ? fail(problem) : ok(dishes);
  }

  static #levelProblem(values, config) {
    const thresholds = check(schema.thresholds, values);

    if (!thresholds.valid) {
      if (schema.thresholds.errors[0].keyword === "exclusiveMinimum")
        return t("app.settings.levelOrder",
          { levels: config.levels.slice(1, 4).map(l => l.name).join(" < ") });
      return thresholds.problem;
    }

    return check(schema.costBase, values.base).problem
      ?? check(schema.costStep, values.step).problem ?? null;
  }

  static areas = rows => parse(schema.areaInputs, rows);

  // the window's starting values from `config` (shared/config): the difficulties (a table: key,
  // label, xp, gold), the areas (each with `was`, its key now, and ☑ apply on), XP Today's
  // thresholds, the level cost
  static formValues(config) {
    const [, spark, glow, aura] = config.levels.map(l => l.max);

    return {
      theme: config.theme,
      dishTypes: config.dishTypes.map(t => ({ ...t })),
      difficulties: config.difficulties.map(({ key, label, xp, gold }) =>
        ({ key, label, xp, gold })),
      areas: config.areas.map(a => ({ ...parse(schema.area, a), was: a.key, apply: true })),
      spark, glow, aura, base: config.levelCost.base, step: config.levelCost.step,
    };
  }

  static toConfig(v, areas = this.areas(v.areas), dishTypes = v.dishTypes.map(this.#dishType)) {
    return {
      theme: v.theme, dishTypes, areas,
      difficulties: Object.fromEntries(v.difficulties.map(d =>
        [d.key, parse(schema.difficulty, d.key === "none" ? { ...d, xp: 0 } : d)])),
      levels: { spark: v.spark, glow: v.glow, aura: v.aura },
      levelCost: { base: v.base, step: v.step },
    };
  }

  static update(formValues, records, config) {
    const areas = this.#validateAreas(formValues.areas);

    if (!areas.valid) return areas;
    const kept = new Set(formValues.areas.map(a => a.was));
    const tasks = [...records.values()];

    for (const area of config.areas.filter(a => !kept.has(a.key))) {
      const n = tasks.filter(r => !r.subtasks?.length && r.area === area.key).length;

      if (n) return fail(t("app.settings.inUse", { name: area.title, n }));
    }

    const dishes = this.#dishes(formValues.dishTypes);

    if (!dishes.valid) return dishes;
    const problem = this.#levelProblem(formValues, config);

    return problem ? fail(problem) : ok(this.toConfig(formValues, areas.value, dishes.value));
  }

  // Stored settings may omit individual overrides. Each field keeps its own default.
  static #read(validator, value, fallback) {
    const result = check(validator, value);

    return result.valid ? result.value : fallback;
  }

  static stored(json = {}) {
    const difficulties = DIFFICULTIES.map(d => ({
      ...d,
      xp: d.key === "none" ? 0 : this.#read(schema.finite, json.difficulties?.[d.key]?.xp, d.xp),
      gold: this.#read(schema.finite, json.difficulties?.[d.key]?.gold, d.gold),
    }));
    const rows = Array.isArray(json.areas) && json.areas.length ? json.areas : AREAS;
    const areas = rows.map(a => ({
      key: String(a.key), icon: a.icon ?? "✦", title: a.title ?? String(a.key),
      name: a.name ?? a.title, color: a.color ?? null,
      label: `${a.icon ?? "✦"} ${a.title ?? a.key}`,
    }));

    return {
      difficulties, areas, theme: this.#read(schema.theme, json.theme, "winx"),
      dishTypes: (Array.isArray(json.dishTypes) ? json.dishTypes : DISH_TYPES).map(this.#dishType),
      period: this.#read(schema.finite, json.cycle?.period, PERIOD),
      promptStart: this.#read(schema.prompt, json.promptStart, prompts.start),
      promptFinal: this.#read(schema.prompt, json.promptFinal, prompts.final),
      levels: Object.fromEntries(Object.entries(LEVELS).map(([k, n]) =>
        [k, this.#read(schema.finite, json.levels?.[k], n)])),
      levelCost: {
        base: this.#read(schema.costBase, json.levelCost?.base, LEVEL_COST.base),
        step: this.#read(schema.costStep, json.levelCost?.step, LEVEL_COST.step),
      },
    };
  }
}
