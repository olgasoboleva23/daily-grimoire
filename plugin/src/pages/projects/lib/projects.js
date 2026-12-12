// Project journal rows, cover URLs and session prompt text for the Projects page.
import { t as tr } from "#/shared/i18n/index.js";
import { JournalEntry } from "../model/journalEntry.js";

export function journalOf(key, { projects, notes, tasks }) {
  const project = projects?.get(key);
  const stages = project?.stages ?? [];
  const entries = [];

  for (const [id, note] of notes ?? []) {
    if (!new JournalEntry(note, id).belongsTo(key)) continue;
    const { target } = note;
    let name, label;

    if (target.kind === "project") {
      name = projects?.get(target.id)?.name;
      label = tr("planning.projects.project");
    } else if (target.kind === "stage") {
      const i = stages.findIndex(s => s.id === target.id);

      name = stages[i]?.name;
      label = name && tr("planning.projects.stageContext", {
        number: String(i + 1).padStart(2, "0"), name,
      });
    } else if (stages.some(s => s.tasks?.includes(target.id))) {
      name = tasks.get(target.id)?.name;
      label = name && tr("planning.projects.taskContext", { name });
    }

    const missing = `${target.kind} deleted`;

    entries.push({ ...note, id, heading: note.title || name || missing,
      label: label || missing, gone: !name });
  }

  return entries.sort((a, b) => b.at.localeCompare(a.at)
    || b.id - a.id);
}

// the cover's resource path; null when there is no cover or its file is gone (the card then shows
// its placeholder block)
export function coverUrl(project, app) {
  const file = project.cover && app.vault.getFileByPath(project.cover);

  return file ? app.vault.getResourcePath(file) : null;
}

// the Start prompt's variables and what each becomes (listed when editing)
const VARIABLES = [
  ["Project_Name", tr("planning.projects.nameVariable")],
  ["Project_Result", tr("planning.projects.resultVariable")],
  ["Project_Notes", tr("planning.projects.notesVariable")],
  ["Last_3_Journal_Entries", tr("planning.projects.entriesVariable")],
  ["Current_Task_Or_Input", tr("planning.projects.taskVariable")],
];

export const PROMPT_VARIABLES = VARIABLES.map(([name, what]) => `{${name}} — ${what}`).join("\n");
