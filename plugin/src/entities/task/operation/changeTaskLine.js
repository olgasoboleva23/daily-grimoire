import { TaskOccurrence } from "../model/taskOccurrence.js";
// Transform just the selected occurrence's family using the native Tasks response.
import { t as tr } from "#/shared/i18n/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { TasksUnavailable } from "#/shared/host/index.js";
import { say } from "#/shared/ui/notice.js";
import { Task } from "../model/task.js";
import { VariantProblem } from "../model/variant.js";
import { TaskOperations, saveRecords } from "./task.js";
import { withSubtasks } from "../model/taskGroup.js";
import { changeSubtasks } from "./subtasks.js";


export const editTaskLine = (task, fn, options = {}) =>
  TaskOperations.transaction(tables => changeTaskLine(task, fn, {}, options, tables));

export function changeTaskLine(t, fn, patch, { expected, isProjectTask, skip }, tables) {
  const { id, src } = t;
  const all = tables.allRecords(), record = all[id];

  if (!record || (src.card && (!RecordOperations.matches(record, t.rec)
    || !record.pool
    && TaskOccurrence.copies(id).some(copy => !copy.completed_on && !copy.skipped_on))))
    return say(tr("planning.tasks.recordChanged"));
  const family = src.card ? [{ task_id: id, raw: t.line }]
    : tables.lines(tables.group(src.dbId), all);
  const index = family.findIndex(row => row.id === src.dbId);
  const row = family[index];

  if (!row || row.task_id !== id || row.raw.trimStart() !== (expected?.line ?? t.line).trimStart()
    || (row.parent ?? undefined) !== src.parent
    || (expected ? !RecordOperations.matches(record, expected.record)
      : new Task("", null, record).current_variant !== t.current_variant))
    return say(tr("planning.tasks.recordChanged"));
  const updated = { ...record, ...patch };
  const patches = {};

  try {
    const result = fn(row.raw);
    const output = result ? result.split("\n").map(line => new Task(line)) : [];
    const plan = output.find(task => task.isOpen);

    if (expected && src.parent == null && t.isOpen && plan && plan.rule !== t.rule)
      patch.recurrence_rule = plan.rule;

    if (record?.archived && (t.isOpen || result?.split("\n").some(l => new Task(l).isOpen)))
      throw new VariantProblem(tr("planning.tasks.restoreFirst"));
    const next = new Task(row.raw, src, updated).nextVariantAfter(result,
      TaskOccurrence.copies(id).filter(r => r.id !== row.id && r.parent == null));
    const rotate = key => {
      const value = new Task("", null, all[key]);

      if (!value.variants.length) return;
      const pos = value.variants.indexOf(value.current_variant);

      if (pos < 0) throw new VariantProblem(tr("planning.tasks.chooseVariant"));
      patches[key] = { ...patches[key],
        current_variant: value.variants[(pos + 1) % value.variants.length] };
    };

    if (next !== null) patch = { ...patch, current_variant: next };
    else if (row.parent != null && t.isOpen && result && new Task(result).isDone) rotate(id);
    const records = { ...all, [id]: updated };
    const span = src.card ? {
      lines: output.flatMap(task => withSubtasks(task.line, id, records)), completed: [],
    } : changeSubtasks(family, index, result, records, {
      unlinkChildren: patch.composition_mode && record?.subtasks?.length
        && !updated.subtasks?.length,
      sync: "subtasks" in patch && !RecordOperations.matches(patch.subtasks, record?.subtasks),
      skip, path: src.path,
    });
    span.completed.forEach(rotate);
    const saved = tables.replace(src.card ? [] : family.slice(span.start, span.end), span.lines);

    if (Object.keys(patch).length) patches[id] = { ...patches[id], ...patch };
    if (Object.keys(patches).length && !saveRecords(patches, null, tables)) return false;
    if (t.isOpen) {
      const alreadyDone = new Set(family.filter(r => r.completed_on).map(r => r.id));

      for (const copy of saved)
        if (copy.completed_on && !alreadyDone.has(copy.id))
          tables.archiveIfUnused(copy.task_id, true);
    }

    return tables.changes.capture(tables, isProjectTask);
  } catch (error) {
    if (!(error instanceof VariantProblem || error instanceof TasksUnavailable)) throw error;
    return say(error.message);
  }
}
