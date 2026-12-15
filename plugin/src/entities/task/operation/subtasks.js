// Tasks generates the next repeat only when a closed child also finishes the parent.
import { TaskGroup } from "../model/taskGroup.js";
import { TasksPluginLine } from "../model/tasksPluginLine.js";
import { MASTER } from "#/shared/config/paths.js";
import { todayYmd } from "#/shared/lib/dates.js";

function closeParent(parent, outcome, rule) {
  const line = TasksPluginLine.format(parent.taskId, parent.row, rule);
  const toggled = TasksPluginLine.toggle(line, parent.taskId, MASTER);
  const done = TasksPluginLine.parse(toggled).find(t => t.isDone);
  const today = done?.doneOn ?? todayYmd();
  let result = toggled;

  if (outcome.status === "skipped")
    result = TasksPluginLine.skipLines(toggled, parent.date < today ? today : null);
  else if (outcome.date && outcome.date !== today)
    result = TasksPluginLine.backdateDone(toggled, outcome.date, today);
  return TasksPluginLine.parse(result).map(item => item.dates);
}

export function changeSubtasks(rows, index, updated, records, { sync, skip, unlinkChildren }) {
  const completed = [], detached = [];
  const { selected, parents } = TaskGroup.at(rows, index);

  // Switching type unlinks the children of this open occurrence, including unfinished ones.
  if (unlinkChildren && selected.isOpen) detached.push(...selected.children.splice(0));

  // Tasks can return both a closed occurrence and its next repeat or moved copy.
  function replacements(group, updates, { sync, nextRepeat }) {
    if (!updates.length) {
      detached.push(...group.children.flatMap(child => child.history()));
      return [];
    }


    const finishes = updates.some(row => row.completed_on || row.skipped_on);
    const moved = !nextRepeat && updates.some(row => row.skipped_on)
      && updates.some(row => !row.completed_on && !row.skipped_on && row.date !== group.date);

    return updates.map(row => {
      if (!row.completed_on && !row.skipped_on && finishes && !moved)
        return TaskGroup.fromRecord(row, group.taskId, records);
      const result = group.updatedOccurrence(row, records, { sync, moved });

      detached.push(...result.detached);
      completed.push(...result.completed);
      return result.group;
    });
  }

  let child = selected;
  let nodes = replacements(selected, updated, { sync, nextRepeat: skip });

  for (const parent of parents) {
    const { outcome, detached: movedChildren } = parent.replaceChild(child, nodes, records);

    detached.push(...movedChildren);
    if (outcome) {
      const result = closeParent(parent, outcome, records[parent.taskId]?.recurrence_rule);

      if (outcome.status === "done") completed.push(parent.taskId);
      nodes = replacements(parent, result, { nextRepeat: true });
    } else nodes = [parent];
    child = parent;
  }

  return { groups: [...nodes, ...detached], completed };
}
