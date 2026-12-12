// Both catalogs expose the same texts and variables. Obsidian chooses which one to display.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";
import "./stubs/dom.mjs";

function catalog(language) {
  const dir = new URL(`../src/shared/i18n/locales/${language}/`, import.meta.url);
  const entries = {};
  function collect(key, node) {
    if (typeof node === "string") {
      entries[key] = [...new Set(node.match(/\{\w+\}/g) ?? [])].sort();
      return;
    }
    for (const [name, value] of Object.entries(node)) collect(key ? `${key}.${name}` : name, value);
  }
  for (const name of readdirSync(dir)) collect("", parse(readFileSync(new URL(name, dir), "utf8")));
  return entries;
}

test("English and Russian have matching translation keys and interpolation fields", () => {
  assert.deepEqual(catalog("ru"), catalog("en"));
});

test("Food and shared actions follow Obsidian's language, with English as the default", async () => {
  for (const [language, save, recipe] of [
    ["ru-RU", "Сохранить", "Рецепты"], ["en", "Save", "Recipes"], ["de", "Save", "Recipes"],
  ]) {
    document.documentElement.lang = language;
    const { t } = await import(`../src/shared/i18n/index.js?language=${language}`);
    assert.equal(t("common.actions.save"), save);
    assert.equal(t("food.recipes"), recipe);
  }
});
