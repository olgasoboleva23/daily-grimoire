// Schedule, append, toggle and remove native task lines in Master.md.
import { MASTER } from "#/shared/config/index.js";
import { undoLines } from "#/shared/vault/index.js";
import { requireTasks } from "#/shared/host/index.js";
import { parseNote } from "#/shared/lib/noteLines.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { Task } from "../model/task.js";
import { editMaster, prependLine, removePrependedLine } from "../model/repository/master.js";
import { recordsFromDisk } from "../model/repository/tasks.js";
import { withSubtasks } from "../model/taskGroup.js";
import * as taskLine from "../model/taskLine.js";
import { editTaskLine, writeTask } from "./changeTaskLine.js";
import { saveTaskRecord } from "./task.js";

// The native task line is prepended only when Master.md exists.
export async function addTask(line) {
  const saved = await prependLine(line);

  if (!saved) say(`${MASTER} not found — task not saved`);
  return saved;
}

// Remove a stage's exclusively owned open task lines only while they are still undated.
export const removeUndatedLines = exclusive => editMaster(text => {
  const lines = text.split("\n"), removed = new Set(), indentShift = new Map();

  for (const item of parseNote(MASTER, text)) {
    const task = Task.of(item);
    const shift = indentShift.get(item.parent) ?? 0;

    if (task.isOpen && exclusive.has(task.id) && !task.date && !task.fields.start)
      removed.add(item.line);
    if (removed.has(item.parent)) {
      const indent = lines[item.line].length - lines[item.line].trimStart().length;
      const parent = lines[item.parent];
      indentShift.set(item.line, shift + indent - (parent.length - parent.trimStart().length));
    }

    if (!indentShift.has(item.line)) indentShift.set(item.line, shift);
  }

  return lines.flatMap((line, i) => removed.has(i) ? [] : [line.slice(indentShift.get(i) ?? 0)])
    .join("\n");
});

export const taskFromPool = (t, day, done, today) => writeTask(async () => {
  const all = await recordsFromDisk();

  if (!all) return false;
  const record = all[t.id];

  if (!record?.pool || record.archived || !RecordOperations.matches(record, t.rec))
    return say("task record changed, try again");
  const line = withSubtasks(taskLine.place(taskLine.create(t.id, today), day, done), all);
  let undo;
  await editMaster(text => {
    undo = undoLines(MASTER, 0, line.split("\n"), null,
      { above: undefined, below: text.split("\n", 1)[0] });
    return line + "\n" + text;
  });
  return undo ? () => writeTask(undo) : say(`${MASTER} not found — task not saved`);
});

export async function placeTask(t, day, done, today) {
  if (t.isPool) return taskFromPool(t, day, done, today);
  return editTaskLine(t, line => {
    const current = new Task(line);

    if (done && current.isOpen && current.isRecurring)
      return taskLine.backdateDone(toggleTaskLine(line, t.src.path), day, today);
    return taskLine.withMoveHistory(line, taskLine.place(line, day, done), today);
  });
}

export const setDue = (t, date) =>
  editTaskLine(t, line => taskLine.withMoveHistory(line, taskLine.setDue(line, date)));

export function toggleTaskLine(line, path, api) {
  return requireTasks(api).executeToggleTaskDoneCommand(line, path);
}

export async function appendTaskRecord(line, id, patch, before) {
  if (!await addTask(line)) return false;
  try {
    if (await saveTaskRecord(id, patch, before)) return id;
  } catch (error) {
    await removePrependedLine(line);
    throw error;
  }

  await removePrependedLine(line);
  return false;
}
