// A project session template with its literal text and supported substitutions.
export class ProjectPrompt {
  constructor(text) { this.text = text; }

  fill(project, entries, input) {
    const journal = entries.slice(0, 3).map(e =>
      `${e.at.slice(0, 10)} · ${e.heading} — ${e.text ?? ""}`.replace(/\s*\n\s*/g, " ")).join("\n");
    const fields = { Project_Name: project.name, Project_Result: project.result,
      Project_Notes: project.notes, Last_3_Journal_Entries: journal,
      Current_Task_Or_Input: input };

    // Drop a label when all of its variables are empty, keeping mixed lines and literal text.
    const lines = this.text.split("\n").filter(line => {
      const keys = [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1])
        .filter(k => Object.hasOwn(fields, k));

      return !keys.length || keys.some(key => fields[key]);
    });
    const prompt = lines.join("\n").replace(/\{(\w+)\}/g, (match, key) =>
      Object.hasOwn(fields, key) ? fields[key] ?? "" : match);

    return input && !this.text.includes("{Current_Task_Or_Input}")
      ? prompt + "\n\n" + input : prompt;
  }
}
