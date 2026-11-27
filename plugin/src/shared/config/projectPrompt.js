// A project session template with its literal text and supported substitutions.
export class ProjectPrompt {
  constructor(text) { this.text = text; }

  fill(project, entries, input) {
    const journal = entries.slice(0, 3).map(e =>
      `${e.at.slice(0, 10)} · ${e.heading} — ${e.text}`.replace(/\s*\n\s*/g, " ")).join("\n");
    const fields = { Project_Name: project.name, Project_Result: project.result ?? "",
      Project_Notes: project.notes ?? "", Last_3_Journal_Entries: journal,
      Current_Task_Or_Input: input };

    return this.text.split("\n").filter(l => journal || l.trim() !== "{Last_3_Journal_Entries}")
      .join("\n")
      .replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(fields, key) ? fields[key] : match);
  }
}
