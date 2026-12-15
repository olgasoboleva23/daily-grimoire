// Let Tasks generate the next repeat when a changed child resolves its parent.
import { TaskGroup } from "../model/taskGroup.js";
import { Task } from "../model/task.js";
import { TasksPluginLine } from "../model/tasksPluginLine.js";
import { todayYmd } from "#/shared/lib/dates.js";

function closeParent(parent, outcome, path) {
  const toggled = TasksPluginLine.toggle(parent.line, parent.id, path);
  const done = toggled.split("\n").map(line => new Task(line)).find(t => t.isDone);
  const today = done?.doneOn ?? todayYmd();

  if (outcome.status === "skipped")
    return TasksPluginLine.skipLines(toggled, parent.isOverdue(today) ? today : null);
  return outcome.date && outcome.date !== today
    ? TasksPluginLine.backdateDone(toggled, outcome.date, today) : toggled;
}

export function changeSubtasks(lines, index, replacement, records, options) {
  const { sync, skip, path, unlinkChildren } = options;
  const { raw, task_id } = lines[index];
  const updated = replacement === null ? [] : replacement.split("\n");
  const completed = [], detached = [];

  if (!/^\s/.test(raw) && !/^\s/.test(lines[index + 1]?.raw ?? "") && !sync &&
    !records[task_id]?.subtasks?.length)
    return { start: index, end: index + 1,
      lines: updated.map(raw => ({ raw, task_id })), completed };

  const { start, end, selected, parents } = TaskGroup.at(lines, index);

  // Switching type unlinks the children of this open occurrence, including unfinished ones.
  if (unlinkChildren && selected.isOpen) detached.push(...selected.children.splice(0));

  // Tasks can return both a closed occurrence and its next repeat or moved copy.
  function replacements(group, updatedLines, { sync, nextRepeat }) {
    if (!updatedLines.length) {
      detached.push(...group.children.flatMap(child => child.history()));
      return [];
    }

    const tasks = updatedLines.map(line => new Task(line));
    const finishes = tasks.some(task => !task.isOpen);
    const moved = !nextRepeat && tasks.some(task => task.isSkipped)
      && tasks.some(task => task.isOpen && task.date !== group.date);

    return tasks.map(task => {
      if (task.isOpen && finishes && !moved)
        return TaskGroup.fromRecord(task.line, group.id, records);
      const result = group.updatedOccurrence(task, records, { sync, moved });

      detached.push(...result.detached);
      completed.push(...result.completed);
      return result.group;
    });
  }

  let child = selected;
  const selectedLines = updated.map(line => selected.indent + line.trimStart());
  let nodes = replacements(selected, selectedLines, { sync, nextRepeat: skip });

  for (const parent of parents) {
    const { outcome, detached: movedChildren } = parent.replaceChild(child, nodes, records);

    detached.push(...movedChildren);
    if (outcome) {
      const result = closeParent(parent, outcome, path);

      if (outcome.status === "done") completed.push(parent.id);
      nodes = replacements(parent, result.split("\n"), { nextRepeat: true });
    } else nodes = [parent];
    child = parent;
  }

  const baseIndent = child.indent.length;
  const outside = detached.flatMap(n => n.toRows(Math.max(0, n.indent.length - baseIndent)));

  return { start, end, lines: [...nodes.flatMap(n => n.toRows()), ...outside], completed };
}
