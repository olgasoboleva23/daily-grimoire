// Transform just the selected occurrence's family using the native Tasks response.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { TasksUnavailable } from "#/shared/host/index.js";
import { say } from "#/shared/ui/notice.js";
import { Task } from "../model/task.js";
import { VariantProblem } from "../model/variant.js";
import { taskDatabase } from "../model/repository/taskDatabase.js";
import { saveRecords } from "./task.js";
import { changeSubtasks } from "./subtasks.js";

export const writeTask = change => taskDatabase.write(change);
export const editTaskLine = (task, fn, options = {}) =>
  writeTask(tables => changeTaskLine(task, fn, {}, options, tables));

export async function changeTaskLine(t, fn, patch, { expected, isProjectTask, drafts, skip }, tables) {
  const { id, src } = t;
  const all = tables.allRecords(), record = all[id];
  const family = tables.group(src.dbId);
  const index = family.findIndex(row => row.id === src.dbId);
  const row = family[index];
  if (!row || row.raw.trimStart() !== (expected?.line ?? t.line).trimStart()
    || (row.parent ?? undefined) !== src.parent
    || (expected ? !RecordOperations.matches(record, expected.record)
      : new Task("", null, record).current_variant !== t.current_variant)
    || Object.keys(drafts?.records ?? {}).some(key => all[key]))
    return say("task record changed, try again");
  const updated = { ...record, ...patch };
  const patches = { ...drafts?.records };
  const lines = family.map(item => item.raw);
  try {
    const result = fn(row.raw, lines);
    if (record?.archived && (t.isOpen || result?.split("\n").some(l => new Task(l).isOpen)))
      throw new VariantProblem("Restore the archived task first");
    const next = new Task(row.raw, null, updated).nextVariantAfter(result,
      tables.copies(id).filter(r => r.id !== row.id && r.parent == null).map(r => r.raw));
    const rotate = key => {
      const value = new Task("", null, all[key] ?? drafts?.records[key]);
      if (!value.variants.length) return;
      const pos = value.variants.indexOf(value.current_variant);
      if (pos < 0) throw new VariantProblem("Choose the next variant");
      patches[key] = { ...patches[key], current_variant: value.variants[(pos + 1) % value.variants.length] };
    };
    if (next !== null) patch = { ...patch, current_variant: next };
    else if (row.parent != null && t.isOpen && result && new Task(result).isDone) rotate(id);
    const span = changeSubtasks(lines, index, result, { ...all, ...drafts?.records, [id]: updated }, {
      sync: "subtasks" in patch && !RecordOperations.matches(patch.subtasks, record?.subtasks),
      skip, path: src.path,
    });
    span.completed.forEach(rotate);
    tables.replace(family.slice(span.start, span.end), span.lines);
    if (Object.keys(patch).length) patches[id] = { ...patches[id], ...patch };
    if (isProjectTask && result === null && record && !record.pool && !record.archived
      && !tables.copies(id, { includeArchived: true }).length
      && !Object.values(all).some(r => r.subtasks?.includes(id))
      && !isProjectTask(id, tables.orm)) patches[id] = null;
    if (Object.keys(patches).length && !await saveRecords(patches, null, tables)) return false;
    return taskDatabase.undo(tables, isProjectTask);
  } catch (error) {
    if (!(error instanceof VariantProblem || error instanceof TasksUnavailable)) throw error;
    return say(error.message);
  }
}
