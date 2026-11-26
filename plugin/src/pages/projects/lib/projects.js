// Project journal rows, cover URLs and session prompt text for the Projects page.
import { JournalEntry } from "../model/journalEntry.js";

export function journalOf(key, { projects, notes, tasks }) {
  const project = projects.get(key);
  const stages = project?.stages ?? [];
  const entries = [];

  for (const [id, note] of notes) {
    if (!new JournalEntry(note, id).belongsTo(key)) continue;
    const { target } = note;
    let name, label;

    if (target.kind === "project") {
      name = projects.get(target.id)?.name;
      label = "Project";
    } else if (target.kind === "stage") {
      const i = stages.findIndex(s => s.id === target.id);

      name = stages[i]?.name;
      label = name && `Stage ${String(i + 1).padStart(2, "0")} · ${name}`;
    } else if (stages.some(s => s.tasks?.includes(target.id))) {
      name = tasks.get(target.id)?.name;
      label = name && `Task · ${name}`;
    }

    const missing = `${target.kind} deleted`;

    entries.push({ ...note, id, heading: note.title || name || missing,
      label: label || missing, gone: !name });
  }

  return entries.sort((a, b) => b.at.localeCompare(a.at)
    || Number(b.id.slice(1)) - Number(a.id.slice(1)));
}

// the cover's resource path; null when there is no cover or its file is gone (the card then shows
// its placeholder block)
export function coverUrl(project, app) {
  const file = project.cover && app.vault.getFileByPath(project.cover);

  return file ? app.vault.getResourcePath(file) : null;
}

// Variables and substitutions for the project session prompt.
export function fillStart(template, project, entries, input) {
  const journal = entries.slice(0, 3).map(e =>
    `${e.at.slice(0, 10)} · ${e.heading} — ${e.text}`.replace(/\s*\n\s*/g, " ")).join("\n");
  const fields = { Project_Name: project.name, Project_Result: project.result ?? "",
    Project_Notes: project.notes ?? "", Last_3_Journal_Entries: journal,
    Current_Task_Or_Input: input };

  return template.split("\n").filter(l => journal || l.trim() !== "{Last_3_Journal_Entries}")
    .join("\n")
    .replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(fields, key) ? fields[key] : match);
}

// the Start prompt's variables and what each becomes (fillStart fills them; listed when editing)
const VARIABLES = [
  ["Project_Name", "название проекта"],
  ["Project_Result", "Result проекта (к чему идём)"],
  ["Project_Notes", "Notes проекта (начальные условия)"],
  ["Last_3_Journal_Entries", "три последние записи журнала; нет записей — строка убирается"],
  ["Current_Task_Or_Input", "задача на сессию, спрашивается перед копированием"],
];

export const PROMPT_VARIABLES = VARIABLES.map(([name, what]) => `{${name}} — ${what}`).join("\n");
