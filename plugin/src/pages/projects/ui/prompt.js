// Copy a project's filled session prompt or the final prompt to the clipboard.
import { t as tr } from "#/shared/i18n/index.js";
import { Notice } from "obsidian";
import { useSettingsStore } from "#/shared/config/index.js";
import { useProjectStore } from "#/entities/project/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import { useNoteStore } from "../model/store/journal.js";
import { journalOf } from "../lib/projects.js";

const settingsStore = useSettingsStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();
const noteStore = useNoteStore();

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    new Notice(tr("planning.projects.promptCopied"));
  } catch {
    new Notice(tr("planning.projects.promptCopyFailed"));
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
