import { database } from "#/shared/db/connection.js";
import { DishType } from "#/shared/config/dishType.js";
import { FinanceRule } from "#/entities/ledger/model/financeRule.js";
import { Pomodoro } from "#/widgets/pomodoro/model/pomodoro.js";
import { readConfig } from "#/shared/config/operation/settings.js";
import { seedTasks } from "./stubs/task-data.mjs";
import { DISH_TYPES } from "#/shared/config/constants/settings.js";
import { storedConfig, writeRawSettings } from "./stubs/preferences.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { TaskOperations } from "#/entities/task/index.js";
// Settings validation, configuration writes and area moves against an in-memory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { Setting, SettingsContract, useSettingsStore, applyConfig, saveConfig } from "#/shared/config/index.js";
import { saveSettings, areaMoves } from "#/features/save-settings/index.js";
import { levelInfo } from "#/widgets/xp/lib/xp.js";

const settingsStore = useSettingsStore();
const storedTasks = () => TaskOperations.read(tables => tables.allRecords());

test("level settings reject invalid costs and allow a constant positive cost", () => {
  applyConfig();
  const v = SettingsContract.formValues(settingsStore), records = new Map();

  for (const base of [0, -1, NaN, Infinity, -Infinity, null, "100"])
    assert.match(SettingsContract.update({ ...v, base }, records, settingsStore).problem, /first level/);
  for (const step of [-1, NaN, Infinity, -Infinity, null, "25"])
    assert.match(SettingsContract.update({ ...v, step }, records, settingsStore).problem, /level increase/);
  assert.equal(SettingsContract.update({ ...v, base: 50, step: 0 }, records, settingsStore).valid, true);
});

test("invalid level costs from config.json use defaults; a zero increase stays zero", () => {
  try {
    for (const value of [0, -1, NaN, Infinity, -Infinity, null, "0"]) {
      applyConfig({ levelCost: { base: value, step: 0 } });
      assert.deepEqual(settingsStore.levelCost, { base: 100, step: 0 });
      assert.deepEqual(levelInfo(250, settingsStore.levelCost.base, settingsStore.levelCost.step),
        { level: 3, progress: 50, cost: 100 });
    }
    for (const value of [-1, NaN, Infinity, -Infinity, null, "0"]) {
      applyConfig({ levelCost: { base: 50, step: value } });
      assert.deepEqual(settingsStore.levelCost, { base: 50, step: 25 });
      assert.deepEqual(levelInfo(125, settingsStore.levelCost.base, settingsStore.levelCost.step),
        { level: 3, progress: 0, cost: 100 });
    }
  } finally {
    applyConfig();
  }
});

test("applyConfig: config.json's numbers over the defaults, the maps again; {} puts the defaults back", () => {
  applyConfig({ difficulties: { easy: { xp: 7 } }, levels: { glow: 40 }, levelCost: { step: 50 },
    areas: [{ key: "home", icon: "🏠", title: "Home", name: "Hearth", color: "#123456" }] });
  assert.equal(settingsStore.xpMap.easy, 7);
  assert.equal(settingsStore.difficulties[0].gold, 2);   // not in the file: the default
  assert.deepEqual(settingsStore.levels.map(l => l.max), [0, 10, 40, 30, Infinity]);
  assert.deepEqual(settingsStore.levelCost, { base: 100, step: 50 });
  assert.deepEqual(settingsStore.areas, [{ key: "home", icon: "🏠", title: "Home", name: "Hearth", color: "#123456", label: "🏠 Home" }]);
  assert.deepEqual([settingsStore.areaMap, settingsStore.areaIcons, settingsStore.areaColors], [{ home: "Hearth" }, { home: "🏠" }, { home: "#123456" }]);
  applyConfig({});
  assert.equal(settingsStore.xpMap.easy, 5);
  assert.deepEqual(settingsStore.areas.map(a => a.key), ["body", "mind", "wealth", "base", "occasions", "rest"]);
});

test("the window's values and back: config.json as the window left it", () => {
  applyConfig({});
  const v = SettingsContract.formValues(settingsStore);
  assert.deepEqual(v.difficulties[1], { key: "medium", label: "⭐⭐ Medium", xp: 10, gold: 5 });
  assert.deepEqual(v.areas[0], { key: "body", icon: "🌺", title: "Body", name: "Vitality", color: "#e8609a", was: "body", apply: true });
  const json = SettingsContract.toConfig({ ...v, glow: 35,
    difficulties: v.difficulties.map(d => d.key === "medium" ? { ...d, xp: 12 } : d) });
  assert.deepEqual(json.difficulties.medium, { xp: 12, gold: 5 });
  assert.deepEqual(json.levels, { spark: 10, glow: 35, aura: 30 });
  assert.deepEqual(json.areas[0], { key: "body", icon: "🌺", title: "Body", name: "Vitality", color: "#e8609a" });
});

test("what the window can't save: an area with tasks taken off, a bad or doubled key, thresholds out of order", () => {
  applyConfig({});
  const v = SettingsContract.formValues(settingsStore), records = new Map([[1, { area: "base" }], [2, { area: "base" }]]);
  assert.equal(SettingsContract.update(v, records, settingsStore).valid, true);
  assert.match(SettingsContract.update({ ...v, areas: v.areas.filter(a => a.key !== "base") }, records, settingsStore).problem, /Base.*2 tasks/);
  assert.match(SettingsContract.update({ ...v, areas: [...v.areas, { key: "body", icon: "x", title: "X" }] }, records, settingsStore).problem, /body.*twice/);
  assert.match(SettingsContract.update({ ...v, areas: [...v.areas, { key: "My Area", icon: "x", title: "X" }] }, records, settingsStore).problem, /My Area/);
  assert.match(SettingsContract.update({ ...v, glow: 5 }, records, settingsStore).problem, /SPARK.*GLOW.*AURA/);
});

test("the area renames include only changed keys with Apply", () => {
  applyConfig({});
  const v = SettingsContract.formValues(settingsStore);
  const areas = v.areas.map(a => a.key === "base" ? { ...a, key: "home" } : a);
  assert.deepEqual(areaMoves({ ...v, areas }), new Map([["base", "home"]]));
  assert.equal(areaMoves({ ...v, areas: areas.map(a => ({ ...a, apply: false })) }).size, 0);
});

test("saveSettings writes and applies config, moves checked areas and reports the count",
  async t => {
    const original = { promptStart: "Saved prompt" };
    const records = {
      1: { name: "Cook", area: "base" },
      2: { name: "Clean", area: "base" },
      3: { name: "Walk", area: "body" },
    };
    await testDatabase(t);
    await saveConfig(original);
    await seedTasks(records);
    const values = SettingsContract.formValues(settingsStore);
    const areas = values.areas.map(area => {
      if (area.key === "base") return { ...area, key: "home", apply: true };
      if (area.key === "body") return { ...area, key: "fitness", apply: false };
      return area;
    });
    const next = { ...values, base: 75, step: 0, areas };

    assert.deepEqual(await saveSettings(next), { moved: 2 });
    assert.deepEqual(await Setting.read(readConfig), { ...original, ...SettingsContract.toConfig(next) });
    assert.deepEqual(settingsStore.levelCost, { base: 75, step: 0 });
    assert.equal(settingsStore.areaMap.home, "Sanctuary");
    assert.deepEqual(await storedTasks(), {
      1: { ...records[1], area: "home" }, 2: { ...records[2], area: "home" }, 3: records[3],
    });
    assert.equal(Notice.last, "✦ Settings saved · 2 tasks moved");
  });

test("a chain of area renames uses each task's original area and skips composite tasks", async t => {
  await testDatabase(t);
  const initial = { 1: { name: "A", area: "body" }, 2: { name: "B", area: "base" },
    3: { name: "C", area: "body", subtasks: [2] }, 4: { name: "D", area: "rest" } };
  await seedTasks(initial);
  const values = SettingsContract.formValues(settingsStore);
  for (const area of values.areas) {
    if (area.was === "body") area.key = "base";
    if (area.was === "base") area.key = "home";
  }

  assert.deepEqual(await saveSettings(values), { moved: 2 });
  assert.deepEqual(await storedTasks(), { ...initial, 1: { ...initial[1], area: "base" }, 2: { ...initial[2], area: "home" } });
});

test("saveSettings reports zero moves when only a setting changes", async t => {
  await testDatabase(t);
  t.after(() => applyConfig());

  assert.deepEqual(await saveSettings({ ...SettingsContract.formValues(settingsStore), theme: "gothic" }), {
    moved: 0,
  });
  assert.equal((await storedConfig()).theme, "gothic");
  assert.equal(settingsStore.theme, "gothic");
  assert.equal(Notice.last, "✦ Settings saved");
});

test("invalid stored settings prevent an edit from changing the active model or saved values", async t => {
  const original = { areas: [null], theme: "gothic" };
  await testDatabase(t);
  await Setting.transaction(() => writeRawSettings(original), "fixture");
  applyConfig({ theme: "da2" });

  await assert.rejects(saveConfig({ promptStart: "new template" }));
  assert.deepEqual(await storedConfig(), { ...original, dishTypes: DISH_TYPES });
  assert.equal(settingsStore.theme, "da2");
});

test("failed area and settings changes are rolled back together and can be retried", async t => {
  const records = { 1: { name: "Sweep", area: "base" }, 2: { name: "Walk", area: "body" } };
  const { io } = await testDatabase(t);
  await seedTasks(records);
  await saveConfig({ promptStart: "Original" });
  const values = SettingsContract.formValues(settingsStore);
  values.areas.find(area => area.was === "base").key = "home";

  io.failing = 1;
  await assert.rejects(saveSettings(values), /disk/);
  assert.deepEqual(await storedConfig(), { promptStart: "Original", dishTypes: DISH_TYPES });
  assert.deepEqual(await storedTasks(), records);
  assert.equal(settingsStore.areaMap.base, "Sanctuary");

  assert.deepEqual(await saveSettings(values), { moved: 1 });
  assert.equal((await storedTasks())[1].area, "home");
  assert.equal(settingsStore.areaMap.home, "Sanctuary");
});

test("recipe tabs keep their IDs and extra fields after reordering, removal and reactivation", async t => {
  await testDatabase(t);
  const tea = { key: "tea", name: "Tea", imported: { icon: "cup" } };
  const cake = { key: "cake", name: "Cake" };
  await saveConfig({ dishTypes: [tea, cake] });
  const types = () => Setting.read(() => DishType.select().all());
  const get = (rows, key) => rows.find(row => row.key === key);
  const initial = await types();
  await saveConfig({ dishTypes: [cake, { key: "tea", name: "Hot tea" }] });
  assert.deepEqual((await storedConfig()).dishTypes, [cake, { ...tea, name: "Hot tea" }]);
  await saveConfig({ dishTypes: [] });
  assert.deepEqual(settingsStore.dishTypes, []);
  const removed = get(await types(), "tea");
  assert.equal(removed.id, get(initial, "tea").id);
  assert.equal(removed.position, null);
  await saveConfig({ dishTypes: [{ key: "tea", name: "Drinks" }] });
  assert.equal(get(await types(), "tea").id, removed.id);
  assert.deepEqual((await storedConfig()).dishTypes, [{ ...tea, name: "Drinks" }]);
});

test("dish type edits are independent, normalized, validated and saved in display order", () => {
  applyConfig();
  const v = SettingsContract.formValues(settingsStore);
  assert.deepEqual(v.dishTypes.map(t => t.key), ["soup", "main", "dessert"]);
  v.dishTypes[0].name = "Changed";
  assert.equal(settingsStore.dishTypes[0].name, "Soups");
  v.dishTypes = [{ key: " #Tea ", name: " Tea " }, { key: "cake", name: "Cake" }];
  const result = SettingsContract.update(v, new Map(), settingsStore);
  assert.equal(result.valid, true);
  const saved = result.value;
  assert.deepEqual(saved.dishTypes, [{ key: "tea", name: "Tea" }, { key: "cake", name: "Cake" }]);
  try {
    applyConfig(saved);
    assert.deepEqual(settingsStore.dishTypes, saved.dishTypes);
    assert.equal(SettingsContract.update({ ...v, dishTypes: [] }, new Map(), settingsStore).valid, true);
    applyConfig(JSON.parse(JSON.stringify(SettingsContract.toConfig({ ...v, dishTypes: [] }))));
    assert.deepEqual(SettingsContract.formValues(settingsStore).dishTypes, []);
    for (const row of [{ key: "#All", name: "A" }, { key: "other", name: "O" },
      { key: "TEA", name: "Again" }, { key: "#", name: "Empty" }, { key: "ok", name: " " }]) {
      assert.ok(SettingsContract.update({ ...v, dishTypes: [...v.dishTypes, row] }, new Map(), settingsStore).problem);
    }
  } finally { applyConfig(); }
});

test("renaming a recipe tab changes just its name and preserves unrelated settings", async t => {
  await testDatabase(t);
  const first = { key: "tea", name: "Tea" }, second = { key: "cake", name: "Cake" };
  await saveConfig({ theme: "winx", dishTypes: [first, second] });
  await database.write(db => {
    db.run(`CREATE TRIGGER keep_positions BEFORE UPDATE OF position ON dish_types
      BEGIN SELECT RAISE(ABORT, 'Renaming a tab reordered tabs'); END;
      CREATE TRIGGER keep_theme BEFORE UPDATE ON preferences WHEN OLD.key = 'theme'
      BEGIN SELECT RAISE(ABORT, 'Renaming a tab touched the theme'); END;`);
    return true;
  });
  const renamed = { ...first, name: "Hot tea" };
  await saveConfig({ theme: "winx", dishTypes: [renamed, second] });
  assert.deepEqual((await storedConfig()).dishTypes, [renamed, second]);
});

test("a preference key can have an independent JSON value in each kind", async t => {
  await testDatabase(t);
  await Setting.transaction(() => {
    Setting.patch({ example: true });
    Pomodoro.patch({ example: { seconds: 60 } });
    FinanceRule.patch({ example: ["food"] });
    Setting.patch({ example: null });
    return true;
  });
  assert.equal((await Setting.all()).example, null);
  assert.deepEqual((await Pomodoro.all()).example, { seconds: 60 });
  assert.deepEqual((await FinanceRule.all()).example, ["food"]);
});
