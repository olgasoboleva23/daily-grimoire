// Filling and saving the shared project prompts with made-up data.
import { useProjectStore } from "#/entities/project/index.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { copyStartPrompt } from "#/pages/projects/ui/prompt.js";
import { savePrompts } from "#/pages/projects/scenario/savePrompts.js";
import { PROMPT_VARIABLES } from "#/pages/projects/lib/projects.js";
import { ProjectPrompt } from "#/shared/config/projectPrompt.js";
import { useSettingsStore, applyConfig, saveConfig } from "#/shared/config/index.js";
import { testDatabase } from "./stubs/database.mjs";
import { DISH_TYPES } from "#/shared/config/constants/settings.js";
import { storedConfig } from "./stubs/preferences.mjs";

const projectStore = useProjectStore();
const settingsStore = useSettingsStore();

test("literal project text and an empty journal in a Start prompt", () => {
  assert.equal(new ProjectPrompt("{Project_Name}\n{Last_3_Journal_Entries}\n{Current_Task_Or_Input}").fill(
    { name: "$&", result: "", notes: "" }, [], "$1"), "$&\n$1");
});

test("the Start prompt's label describes each supported variable", () => {
  for (const name of ["Project_Name", "Project_Result", "Project_Notes",
    "Last_3_Journal_Entries", "Current_Task_Or_Input"]) {
    assert.match(PROMPT_VARIABLES, new RegExp(`\\{${name}\\} — \\S`));
    assert.notEqual(new ProjectPrompt(`{${name}}x`).fill( { name: "N", result: "R", notes: "O" },
      [{ at: "2026-11-20T10:00", heading: "H", text: "T" }], "I"), `{${name}}x`);
  }
});

test("savePrompts trims both templates, updates the config and keeps other keys", async t => {
  await testDatabase(t);
  await saveConfig({ theme: "gothic" });
  const { promptStart, promptFinal } = settingsStore;
  t.after(() => applyConfig({ promptStart, promptFinal }));

  await savePrompts({ promptStart: "  Start {Project_Name}\n", promptFinal: " Final " });

  assert.deepEqual(await storedConfig(), {
    dishTypes: DISH_TYPES, theme: "gothic", promptStart: "Start {Project_Name}", promptFinal: "Final",
  });
  assert.equal(settingsStore.promptStart, "Start {Project_Name}");
  assert.equal(settingsStore.promptFinal, "Final");
});

test("copyStartPrompt copies the filled template with the supplied task", async t => {
  const own = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const start = settingsStore.promptStart;
  const values = [];
  Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async text => values.push(text) },
  });
  projectStore.projects = new Map([[1, { name: "Garden", result: "A plan" }]]);
  applyConfig({ promptStart: "{Project_Name}\n{Project_Result}\n{Current_Task_Or_Input}" });
  t.after(() => {
    applyConfig({ promptStart: start });
    projectStore.projects = new Map();
    if (own) Object.defineProperty(navigator, "clipboard", own);
    else delete navigator.clipboard;
  });

  await copyStartPrompt(1, "Choose seeds");
  assert.deepEqual(values, ["Garden\nA plan\nChoose seeds"]);
  assert.equal(Notice.last, "Промпт скопирован");
});
