// Copy a project's filled session prompt or the final prompt to the clipboard.
import { Notice } from "obsidian";
import { settingsStore } from "#/shared/config/index.js";
import { projectStore } from "#/entities/project/index.js";
import { taskStore } from "#/entities/task/index.js";
import { noteStore } from "../model/store/journal.js";
import { journalOf } from "../lib/projects.js";

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    new Notice("Промпт скопирован");
  } catch {
    new Notice("Не удалось скопировать промпт");
  }
}

export async function copyStartPrompt(projectKey, task) {
  const projects = projectStore.projects;
  const project = projects?.get(projectKey);

  if (!project) return;
  const entries = journalOf(projectKey, { projects, notes: noteStore.notes,
    tasks: taskStore.records });

  await copy(settingsStore.startPrompt.fill(project, entries, task ?? ""));
}

export const copyFinalPrompt = () => copy(settingsStore.promptFinal);
