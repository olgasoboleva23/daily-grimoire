import "./stubs/dom.mjs";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { testDatabase } from "./stubs/database.mjs";
import { database } from "#/shared/db/connection.js";
import * as sass from "sass";
import postcss from "postcss";
import { useSettingsStore, applyConfig, THEMES, DATABASE, saveConfig, THEME_IMAGES } from "#/shared/config/index.js";
import { settingsValues, toConfig } from "#/features/save-settings/index.js";
import { useTheme } from "#/app/theme.js";
import { chartColor } from "#/shared/lib/chart.js";

const settingsStore = useSettingsStore();

after(() => { applyConfig(); GlobalRegistrator.unregister(); });

test("theme follows loaded/synced settings, late images, reset and plugin unload", async t => {
  const { files, plugin, app, image } = await testDatabase(t);
  const events = new Map(), draws = [];
  const on = (name, fn) => {
    const listeners = events.get(name) ?? new Set();
    events.set(name, listeners); listeners.add(fn);
    return { off: () => listeners.delete(fn) };
  };
  const fire = (name, ...args) => events.get(name)?.forEach(fn => fn(...args));
  app.metadataCache.on = app.vault.on = on;
  app.vault.getResourcePath = f => `app://vault/${f.path}`;
  app.workspace.trigger = event => draws.push(event);
  await saveConfig({ theme: "gothic" });
  const gothic = image();
  useTheme(plugin);
  assert.equal(settingsStore.theme, "gothic");
  assert.ok(document.body.classList.contains("ui-theme-gothic"));
  assert.equal(document.body.style.getPropertyValue("--ui-theme-image"), "none");
  const asset = `${THEME_IMAGES}/gothic.avif`;
  files[asset] = "image"; fire("create", { path: asset });
  assert.match(document.body.style.getPropertyValue("--ui-theme-image"), /gothic\.avif/);

  for (const { value } of THEMES) {
    const json = toConfig({ ...settingsValues(settingsStore), theme: value });
    assert.equal(json.theme, value);
    assert.equal(json.levelCost.base, 100);
    await saveConfig(json);
    assert.equal(settingsStore.theme, value);
    assert.equal(document.body.classList.contains(`ui-theme-${value}`), value !== "winx");
  }
  await saveConfig({ theme: "missing" });
  assert.equal(settingsStore.theme, "winx");
  assert.equal(document.body.style.getPropertyValue("--ui-theme-image"), "");
  files[DATABASE] = gothic;
  await database.refresh();
  assert.equal(settingsStore.theme, "gothic");
  assert.ok(draws.includes("ui:theme"));
  plugin.unload();
  assert.equal(document.body.className, "");
  assert.equal(document.body.style.getPropertyValue("--ui-theme-image"), "");
  const count = draws.length;
  fire("create", { path: asset });
  assert.equal(draws.length, count);
});

test("each theme defines the palette in Winx only and ships its AVIF and heading font", () => {
  const styles = new URL("../src/shared/styles/", import.meta.url).pathname;
  const defaults = postcss.parse(sass.compile(`${styles}_tokens.scss`).css);
  const required = new Set();
  defaults.walkDecls(d => required.add(d.prop));
  const themes = postcss.parse(sass.compile(`${styles}_themes.scss`).css);
  const fonts = readFileSync(`${styles}_fonts.scss`, "utf8");
  const expected = { "winx-dark": "Cinzel", gothic: "Pirata One", da2: "Cinzel Decorative",
    "heavenly-delusion": "ui-monospace, monospace" };
  for (const [name, font] of Object.entries(expected)) {
    const rule = themes.nodes.find(r => r.selector?.startsWith(`body.ui-theme-${name} `));
    assert.ok(rule.selector.includes('.workspace-leaf-content[data-type=ui-app]'));
    const declarations = new Map(rule.nodes.map(d => [d.prop, d.value]));
    for (const token of required) assert.ok(declarations.has(token), `${name}: ${token}`);
    if (font === "ui-monospace, monospace") assert.equal(declarations.get("--ui-font-deco"), font);
    else {
      assert.equal(declarations.get("--ui-font-deco"), `"${font}"`);
    assert.ok(fonts.includes(`font-family: ${font};`) || fonts.includes(`font-family: "${font}";`));
    }
    assert.ok(existsSync(new URL(`../../00 System/Assets/themes/${name}.avif`, import.meta.url)));
  }
});

test("two charts resolve a palette token on their own canvas", t => {
  const chart = color => {
    const canvas = document.body.appendChild(document.createElement("canvas"));
    canvas.style.setProperty("--ui-pink-deep", color);
    t.after(() => canvas.remove());
    return { canvas };
  };
  const first = chart("#f4a6c8"), second = chart("#a3201f");
  const pink = chartColor("--ui-pink-deep", 0.3);
  assert.equal(pink({ chart: first }), "rgba(244, 166, 200, 0.3)");
  assert.equal(pink({ chart: second }), "rgba(163, 32, 31, 0.3)");
});

test("theme XP names follow the same custom thresholds and survive settings round trips", () => {
  const expected = {
    winx: ["VOID", "SPARK", "GLOW", "AURA", "TRANSFORMATION"],
    "winx-dark": ["VOID", "SPARK", "GLOW", "AURA", "TRANSFORMATION"],
    gothic: ["Затишье", "Искра", "Поток", "Разряд", "Буря"],
    "heavenly-delusion": ["Тишина", "Эхо", "Сигнал", "Контакт", "Горизонт"],
    da2: ["Покой", "Пробуждение", "Пламя", "Сияние", "Справедливость"],
  };
  try {
    for (const [theme, names] of Object.entries(expected)) {
      applyConfig({ theme, levels: { spark: 12, glow: 24, aura: 36 } });
      assert.deepEqual(settingsStore.levels.map(l => l.name), names);
      assert.deepEqual(settingsStore.levels.map(l => l.max), [0, 12, 24, 36, Infinity]);
      assert.equal(settingsStore.levels.find(l => 25 <= l.max).name, names[3]);
      const saved = toConfig(settingsValues(settingsStore));
      assert.deepEqual(saved.levels, { spark: 12, glow: 24, aura: 36 });
      applyConfig(saved);
      assert.deepEqual(settingsStore.levels.map(l => l.name), names);
    }
  } finally { applyConfig(); }
});
