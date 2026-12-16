// Save the definition and any calendar dates together.
import { t as tr } from "#/shared/i18n/index.js";
import { isProjectTask } from "#/entities/project/index.js";
import { say } from "#/shared/ui/notice.js";
import { Notice } from "obsidian";
import {
  Task, SubtaskDrafts, TasksPluginLine, VariantProblem, TaskOperations,
  TaskOccurrence, TaskContract, TaskGroup,
} from "#/entities/task/index.js";

// Reuse a matching definition by name. A Pool entry needs only a definition.
// A dated task saves its occurrences and any new child definitions in the same transaction.
export const saveNewTask = (...args) =>
  TaskOperations.transaction(tables => saveNew(tables, ...args));

function saveNew(tables, name, formValues, result, oldId = null, onSaved,
  { inProject = false } = {}) {
  const parsed = tables.allRecords();
  const native = TasksPluginLine.parse(result);
  const final = native[0]?.words || name;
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
  if (old !== null && old !== oldId && ((formValues.composition_mode === "steps"
    && parsed[old].subtasks?.length) || (parsed[old].composition_mode === "steps"
    && (formValues.composition_mode || formValues.subtasks?.length))))
    return say(tr("planning.tasks.recordChanged"));
  const id = old ?? tables.addRecord({ name: final });

  const prepared = SubtaskDrafts.prepare(formValues, tables, final);

  if (!prepared.valid) return void new Notice(prepared.problem);
  const resultFields = old === null ? TaskContract.create(prepared.value)
    : TaskContract.update(prepared.value, parsed[id]);

  if (!resultFields.valid) return void new Notice(resultFields.problem);
  const patch = {
    ...resultFields.value, name: final,
    ...formValues.pool ? { pool: true } : {},
  };

  // The native editor can rename a new occurrence into a different definition.
  // Step IDs belong to the definition from which the form was opened.
  if (patch.steps && id !== oldId)
    patch.steps = patch.steps.map(({ id: _id, ...step }) => step);

  const plan = native.find(task => task.isOpen);

  if (plan?.rule) patch.recurrence_rule = plan.rule;
  const record = { ...parsed[id], ...patch };

  if (!("variants" in prepared.value) && record.variants) {
    const checked = TaskContract.variants(record.variants, record.current_variant);

    if (!checked.valid) return void new Notice(checked.problem);
  }

  const patches = { [id]: patch };
  const saved = () => {
    if (onSaved) onSaved(tables.changes.capture(isProjectTask));
    return id;
  };

  if (formValues.pool) return tables.saveRecords(patches) && saved();
  let variant;

  try {
    variant = new Task(record, id)
      .nextVariantAfter(native.map(item => item.dates), TaskOccurrence.copies(id));
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    return void say(error.message);
  }

  if (variant !== null) patch.current_variant = variant;
  if (!tables.saveRecords(patches)) return false;
  const treeRecords = tables.allRecords();
  tables.replace([], native.map(item => TaskGroup.fromRecord(item.dates, id, treeRecords)));
  if (!inProject && native.some(task => task.isDone)) tables.archiveIfUnused(id, true);
  return saved();
}
