import { requireTasks } from "#/shared/host/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { taskDatabase } from "../model/repository/taskDatabase.js";
import { withSubtasks } from "../model/taskGroup.js";
import { Task } from "../model/task.js";
import * as taskLine from "../model/taskLine.js";
import { editTaskLine, writeTask } from "./changeTaskLine.js";

export const removeUndatedLines = (candidates, isProjectTask) => writeTask(tables => {
  const removed = new Set();
  for (const id of candidates) {
    if (isProjectTask(id, tables.orm)) continue;
    for (const row of tables.copies(id)) {
      const task = new Task(row.raw);
      if (task.isOpen && !task.date && !task.fields.start) removed.add(row.id);
    }
  }
  const groups = new Map();
  for (const key of removed) {
    const group = tables.group(key);
    groups.set(group[0].id, group);
  }
  for (const group of groups.values()) {
    const shift = new Map(), kept = [];
    for (const row of group) {
      const parent = group.find(r => r.id === row.parent);
      const offset = (shift.get(row.parent) ?? 0) + (parent && removed.has(parent.id)
        ? row.raw.length - row.raw.trimStart().length - parent.raw.length + parent.raw.trimStart().length : 0);
      shift.set(row.id, offset);
      if (!removed.has(row.id)) kept.push(row.raw.slice(offset));
    }
    tables.replace(group, kept);
  }
  return true;
});

export const taskFromPool = (t, day, done, today) => writeTask(tables => {
  const all = tables.allRecords(), record = all[t.id];
  if (!record?.pool || record.archived || !RecordOperations.matches(record, t.rec))
    return say("task record changed, try again");
  const group = withSubtasks(taskLine.place(taskLine.create(t.id, today), day, done), all);
  tables.replace([], group.split("\n"));
  return taskDatabase.undo(tables);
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
