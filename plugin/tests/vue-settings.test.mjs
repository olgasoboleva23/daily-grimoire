import "./stubs/dom.mjs";
import { seedTasks } from "./stubs/task-data.mjs";
import { DISH_TYPES } from "#/shared/config/constants/settings.js";
import { storedConfig } from "./stubs/preferences.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { TaskOperations } from "#/entities/task/index.js";
// Settings entry points, fields and saving through the window test frame.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { useSettingsStore, saveConfig, applyConfig } from "#/shared/config/index.js";

const settingsStore = useSettingsStore();

let mount, testWindows, registerCommands, PageNavigation;
before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
  ({ registerCommands } = await import("#/app/commands.ts"));
  PageNavigation = (await import("#/app/tab/PageNavigation/index.vue")).default;
});

test("Settings command shows five tabs, requires numbers and keeps invalid values for editing",
  async t => {
    const records = { 1: { name: "Sweep", area: "base" }, 2: { name: "Walk", area: "body" } };
    const { app } = await testDatabase(t);
    await seedTasks(records);
    const commands = new Map();
    registerCommands({ app, addCommand: x => commands.set(x.id, x) });
    const windows = testWindows();

    try {
      const saving = commands.get("settings").callback();
      assert.equal(windows.all.length, 1);
      const [w] = windows.all;
      const tabs = w.wrapper.findAll(".ui-tabs__tab");
      assert.equal(w.title, "✦ Settings");
      assert.deepEqual(tabs.map(tab => tab.text()),
        ["Appearance", "Difficulties", "Areas", "XP Today & Level", "Recipes"]);
      const pane = () => w.wrapper.get(".ui-window__pane:not([hidden])");
      const save = w.wrapper.get(".ui-window__submit");
      assert.equal(save.text(), "Save");
      assert.equal(pane().get("button.mod-cta").text(), "Winx");
      assert.deepEqual(await storedConfig(), { dishTypes: DISH_TYPES });

      await tabs[1].trigger("click");
      const difficulty = pane().findAll(".ui-field-list__line").at(-1);
      assert.equal(difficulty.text(), "No XP");
      assert.equal(difficulty.get('input[placeholder="XP"]').element.readOnly, true);
      const gold = difficulty.get('input[placeholder="gold"]');
      await gold.setValue("");
      assert.equal(save.element.disabled, true);
      await gold.setValue("0");

      await tabs[2].trigger("click");
      const base = pane().findAll(".ui-field-list__line").find(row =>
        row.findAll('textarea[placeholder="body"]').some(i => i.element.value === "base"));
      assert.equal(base.get('input[type="color"]').element.value, "#4fb59a");
      assert.equal(base.get('input[aria-label="Apply"]').element.checked, true);
      await base.get('textarea[placeholder="body"]').setValue("home");

      await tabs[3].trigger("click");
      const first = pane().get('input[placeholder="100"]');
      const step = pane().get('input[placeholder="25"]');
      await first.setValue("");
      assert.equal(save.element.disabled, true);
      await first.setValue("0");
      await step.setValue("0");
      await w.submit();
      assert.match(Notice.last, /first level must cost/);
      assert.deepEqual(windows.all, [w]);
      assert.equal(first.element.value, "0");
      assert.deepEqual(await storedConfig(), { dishTypes: DISH_TYPES });

      await first.setValue("75");
      await w.submit();
      await saving;
      assert.deepEqual(settingsStore.levelCost, { base: 75, step: 0 });
      assert.equal((await TaskOperations.read(tables => tables.record(1))).area, "home");
      assert.equal(Notice.last, "✦ Settings saved · 1 tasks moved");
    } finally { windows.restore(); }
  });

test("Other → Settings opens the window and closes the drawer", async t => {
  await testDatabase(t);
  const windows = testWindows();
  const nav = mount(PageNavigation, {
    global: { provide: { ui: { state: { page: "dashboard" }, go: async () => {} } } },
  });

  try {
    await nav.findAll(".ui-btn--rail").at(-1).trigger("click");
    await nav.get(".ui-menu__row--last button").trigger("click");
    assert.equal(windows.all.length, 1);
    assert.equal(nav.find(".ui-drawer").exists(), false);
    const [w] = windows.all;
    assert.equal(w.title, "✦ Settings");
    await w.close();
    assert.deepEqual(await storedConfig(), { dishTypes: DISH_TYPES });
  } finally { windows.restore(); nav.unmount(); }
});

test("a saved empty Recipes list allows saving the theme", async t => {
  const initial = { dishTypes: [] };
  const { app } = await testDatabase(t);
  await saveConfig(initial);
  t.after(() => applyConfig());
  const commands = new Map();
  registerCommands({ app, addCommand: x => commands.set(x.id, x) });
  const windows = testWindows();
  t.after(windows.restore);
  const saving = commands.get("settings").callback();
  const w = await windows.next();

  await w.wrapper.get('button[title="Gothic"]').trigger("click");
  await w.submit();
  const saved = await storedConfig();

  assert.deepEqual(saved.dishTypes, []);
  assert.equal(saved.theme, "gothic");
  await saving;
});
