import { TaskOccurrence } from "#/entities/task/index.js";
// Create a task record and its native line together, with stale checks and rollback.
import { t as tr } from "#/shared/i18n/index.js";
import { isProjectTask } from "#/entities/project/index.js";
import { say } from "#/shared/ui/notice.js";
import { Notice } from "obsidian";
import {
  Task, SubtaskDrafts, TasksPluginLine, VariantProblem, TaskOperations,
  saveRecords, taskContract, withSubtasks,
} from "#/entities/task/index.js";

// Reuse a matching definition by name. A Pool entry needs only a definition.
// A dated task saves its occurrences and any new child definitions in the same transaction.
export const saveNewTask = (...args) =>
  TaskOperations.transaction(tables => saveNew(tables, ...args));

function saveNew(tables, name, pick, result, oldId = null, onSaved, { inProject = false } = {}) {
  const parsed = tables.allRecords();
  const final = new Task(result.split("\n", 1)[0]).words || name;
  const finalKey = Task.nameKey(final);
  const selected = parsed[oldId];

  if (inProject && oldId !== null && (!selected || selected.archived
    || Task.nameKey(selected.name ?? String(oldId)) !== Task.nameKey(name)))
    return say(tr("planning.tasks.recordChanged"));
  const same = id => !parsed[id]?.archived &&
    Task.nameKey(parsed[id]?.name ?? "") === finalKey;
  const picked = inProject && oldId !== null && Task.nameKey(name) === finalKey;
  let old = picked || same(oldId) ? oldId : null;

  if (old === null && (!inProject || oldId !== null))
    old = Object.keys(parsed).map(Number).find(same) ?? null;
  // A type change was confirmed for the selected task, not for a namesake with its own steps.
  if (old !== null && old !== oldId && ((pick.composition_mode === "steps"
    && parsed[old].subtasks?.length) || (parsed[old].composition_mode === "steps"
    && (pick.composition_mode || pick.subtasks?.length))))
    return say(tr("planning.tasks.recordChanged"));
  const id = old ?? tables.addRecord({ name: final });
  const back = TasksPluginLine.fromEditor(result, id);

  const prepared = SubtaskDrafts.prepare(pick, tables, final);

  if (!prepared.valid) return void new Notice(prepared.problem);
  const resultFields = taskContract.task(prepared.value, parsed[id]);

  if (!resultFields.valid) return void new Notice(resultFields.problem);
  const patch = {
    ...old ? {} : { goal: null },
    ...resultFields.value, name: final, ...pick.pool ? { pool: true } : {},
  };

  // The native editor can rename a new occurrence into a different definition.
  // Step IDs belong to the definition from which the form was opened.
  if (patch.steps && id !== oldId)
    patch.steps = patch.steps.map(({ id: _id, ...step }) => step);

  const native = back.line.split("\n").map(line => new Task(line));
  const plan = native.find(task => task.isOpen);

  if (plan?.rule) patch.recurrence_rule = plan.rule;
  const record = { ...parsed[id], ...patch };
  const checked = taskContract.variants(record.variants ?? [], record.current_variant);

  if (!checked.valid) return void new Notice(checked.problem);
  const patches = { [id]: patch };
  const saved = () => {
    if (onSaved) onSaved(tables.changes.capture(tables, isProjectTask));
    return id;
  };

  if (pick.pool) return saveRecords(patches, null, tables) && saved();
  let variant;

  try {
    variant = new Task(TasksPluginLine.create(id), { id }, record)
      .nextVariantAfter(back.line, TaskOccurrence.copies(id));
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    return void say(error.message);
  }

  if (variant !== null) patch.current_variant = variant;
  if (!saveRecords(patches, null, tables)) return false;
  const treeRecords = tables.allRecords();
  tables.replace([], back.line.split("\n").flatMap(line => withSubtasks(line, id, treeRecords)));
  if (!inProject && native.some(task => task.isDone)) tables.archiveIfUnused(id, true);
  return saved();
}
