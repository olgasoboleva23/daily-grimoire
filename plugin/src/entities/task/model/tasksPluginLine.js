// The Tasks plugin exchanges a checkbox, a description and native fields with Daily Grimoire.
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { requireTasks } from "#/shared/host/index.js";
import { RepeatRule } from "./repeatRule.js";

const FIELD = /\[(\w+):: ([^\]]*)\]/g;
const SPACED = new RegExp(`\\s*${FIELD.source}`, "g");   // a field with the spaces before it

const ANY = /^\s*- \[.\]/;

// every [key:: value] of a line, by key
export const fieldsOf = line =>
  Object.fromEntries([...line.matchAll(FIELD)].map(m => [m[1], m[2]]));

// a line with one field set (replaced in place, or added at the end); null drops it
export function withField(line, key, value) {
  const text = value === null ? "" : ` [${key}:: ${value}]`;
  let found = false;
  const out = line.replace(SPACED, (m, k) => k !== key || found ? m : (found = true, text));

  return found ? out : line.trimEnd() + text;
}

const wordsOf = line =>
  line.replace(ANY, "").replace(/^\s*- /, "").replace(FIELD, "")
    .replace(/!\[\[[^\]]*\]\]/g, "").replace(/#[^\s]+/g, "").replace(/\s+/g, " ").trim();

export class TasksPluginLine {
  constructor(line) {
    this.line = line;
    this.fields = fieldsOf(line);
  }

  get words() { return wordsOf(this.line); }
  get status() { return this.line.match(/^\s*- \[(.)\]/)?.[1] ?? null; }
  get isOpen() { return this.status === " "; }
  get isDone() { return /^[xX]$/.test(this.status ?? ""); }
  get isSkipped() { return this.status === "-"; }
  get date() { return this.fields.due ?? null; }
  get doneOn() { return this.fields.completion ?? null; }
  get skippedOn() { return this.fields.cancelled ?? null; }
  get rule() { return this.fields.repeat ?? null; }
  get repeatRule() { return this.rule && new RepeatRule(this.rule); }

  get dates() {
    if (this.isDone !== !!this.doneOn || this.isSkipped !== !!this.skippedOn)
      throw new Error("Task completion or skip date is missing");
    return { date: this.date, completed_on: this.doneOn, skipped_on: this.skippedOn };
  }

  static parse(result) {
    return result.split("\n").filter(line => ANY.test(line)).map(line => new TasksPluginLine(line));
  }

  static format(text, row, rule) {
    const status = row.completed_on ? "x" : row.skipped_on ? "-" : " ";
    const fields = { repeat: rule, due: row.date, completion: row.completed_on,
      cancelled: row.skipped_on };
    let line = `- [${status}] ${text}`;

    for (const [key, value] of Object.entries(fields))
      if (value) line += ` [${key}:: ${value}]`;
    return line;
  }

  static create = text => `- [ ] ${text}`;

  static setDue(line, date) {
    if (!new TasksPluginLine(line).isOpen) return line;
    return withField(line, "due", date || null);
  }

  // Keep the old plan only when an open occurrence moves off a day that has already started.
  static withMoveHistory(line, updated, today) {
    const before = new TasksPluginLine(line);

    if (!before.isOpen || !before.date || updated.includes("\n")) return updated;
    const after = new TasksPluginLine(updated);

    if (!after.isOpen || !after.date || after.date === before.date) return updated;

    const movedOn = today ?? todayYmd();

    if (before.date > movedOn) return updated;
    const skipped = withField(line.replace(/^(\s*- \[) /, "$1-"), "cancelled", movedOn);

    return `${updated}\n${skipped}`;
  }

  // Place one copy. The Tasks plugin produces the next copy when completing a recurring task.
  static place(line, date, done) {
    if (!ANY.test(line)) return line;
    const base = withField(line, "completion", null)
      .replace(/^(\s*- \[)./, `$1${done ? "x" : " "}`);

    return done ? withField(base, "completion", date) : this.setDue(base, date);
  }

  static withName(line, name) {
    const box = line.match(ANY)?.[0];

    return box ? [`${box} ${name}`, ...line.match(FIELD) ?? []].join(" ") : line;
  }

  static toggle(line, id, path, api) {
    const tasks = requireTasks(api);

    if (id == null) return tasks.executeToggleTaskDoneCommand(line, path);
    const result = tasks.executeToggleTaskDoneCommand(TasksPluginLine.withName(line, id), path);

    return result.split("\n").map(raw => TasksPluginLine.withName(raw, id)).join("\n");
  }

  // Completing a recurring task in the editor returns two lines. Restore the ID on both.
  static fromEditor(result, id) {
    const lines = result.split("\n").filter(line => ANY.test(line));

    return { name: new TasksPluginLine(lines[0]).words, line: lines.map(line => TasksPluginLine.withName(line, id)).join("\n") };
  }

  static pause = line => withField(line, "due", null);

  static resume = (line, today) =>
    withField(this.pause(line), "due", new TasksPluginLine(line).repeatRule?.firstDay(today) ?? today);

  static togglePause = (line, today) =>
    !new TasksPluginLine(line).date ? this.resume(line, today) : this.pause(line);

  // Move completion and the "when done" copy together, respecting weekly weekdays.
  static backdateDone(toggled, date, today) {
    return toggled.split("\n").map(line => {
      const task = new TasksPluginLine(line);

      if (task.isDone) return this.place(line, date, true);
      if (!task.isOpen) return line;
      const anchor = task.date;
      const delta = task.repeatRule?.backdateShift(anchor, date, today);

      if (!delta) return line;
      return line.replace(FIELD, (match, key, day) =>
        key === "due" ? `[${key}:: ${addDays(day, delta)}]` : match);
    }).join("\n");
  }

  // For a missed task the next copy starts from the day it was skipped.
  static skipLines(toggled, from = null) {
    return toggled.split("\n").map(line => {
      if (/^\s*- \[x\]/.test(line))
        return line.replace(/^(\s*- \[)x/, "$1-").replace("[completion:: ", "[cancelled:: ");
      const task = new TasksPluginLine(line);
      const day = from && task.isOpen && task.repeatRule?.firstDay(from);

      return day ? this.setDue(line, day) : line;
    }).join("\n");
  }
}
