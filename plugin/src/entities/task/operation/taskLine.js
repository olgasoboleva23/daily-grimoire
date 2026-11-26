// Build the native task lines used by the Tasks editor and Master.md operations.
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { ANY, FIELD, withField } from "#/shared/lib/lineItem.js";
import { Task } from "../model/task.js";

const DATES = ["due", "scheduled", "start"];

export const create = (text, today) => `- [ ] ${text} [created:: ${today}]`;

export function setDue(line, date) {
  if (!new Task(line).isOpen) return line;
  return withField(withField(line, "scheduled", null), "due", date || null);
}

// Place one copy. The Tasks plugin produces the next copy when completing a recurring task.
export function place(line, date, done) {
  if (!ANY.test(line)) return line;
  const base = withField(line, "completion", null)
    .replace(/^(\s*- \[)./, `$1${done ? "x" : " "}`);

  return done ? withField(base, "completion", date) : setDue(base, date);
}

export function withName(line, name) {
  const box = line.match(ANY)?.[0];

  return box ? [`${box} ${name}`, ...line.match(FIELD) ?? []].join(" ") : line;
}

// Completing a recurring task in the editor returns two lines. Restore the ID on both.
export function fromEditor(result, id) {
  const lines = result.split("\n").filter(line => ANY.test(line));

  return { name: new Task(lines[0]).words, line: lines.map(line => withName(line, id)).join("\n") };
}

export const pause = line => DATES.reduce((current, key) => withField(current, key, null), line);

export const resume = (line, today) =>
  withField(pause(line), "due", new Task(line).firstDay(today) ?? today);

export const togglePause = (line, today) =>
  new Task(line).isPaused ? resume(line, today) : pause(line);

// Move completion and the "when done" copy together, respecting weekly weekdays.
export function backdateDone(toggled, date, today) {
  const shift = diffDays(date, today);

  return toggled.split("\n").map(line => {
    const task = new Task(line);

    if (task.isDone) return place(line, date, true);
    if (!task.isOpen || !task.whenDone) return line;
    const weekday = /^every week on /i.test(task.rule) && task.date;
    const delta = weekday ? diffDays(task.firstDay(addDays(date, 1)), task.date) : shift;

    return line.replace(FIELD, (match, key, day) =>
      DATES.includes(key) ? `[${key}:: ${addDays(day, delta)}]` : match);
  }).join("\n");
}

// For a missed task the next copy starts from the day it was skipped.
export function skipLines(toggled, from = null) {
  return toggled.split("\n").map(line => {
    if (/^\s*- \[x\]/.test(line))
      return line.replace(/^(\s*- \[)x/, "$1-").replace("[completion:: ", "[cancelled:: ");
    const task = new Task(line);
    const day = from && task.isOpen && task.firstDay(from);

    return day ? setDue(line, day) : line;
  }).join("\n");
}
