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
export async function saveNewTask(name, formValues, result, oldId = null, onSaved, options = {}) {
  let undo;
  const id = await TaskOperations.transaction(tables => {
    const saved = saveNew(tables, name, formValues, result, oldId, options);

    if (saved && onSaved) undo = tables.changes.capture(isProjectTask);
    return saved;
  });

  if (id && onSaved) onSaved(undo);
  return id;
}

function saveNew(tables, name, formValues, result, oldId, { inProject = false }) {
  const names = inProject && oldId === null ? undefined : tables.activeNames();
  const native = TasksPluginLine.parse(result);
  const final = native[0]?.words || name;
  const finalKey = Task.nameKey(final);
  const selected = names?.find(row => row.id === oldId);

  if (inProject && oldId !== null
    && (!selected || Task.nameKey(selected.name) !== Task.nameKey(name)))
    return say(tr("planning.tasks.recordChanged"));
  const same = row => Task.nameKey(row.name) === finalKey;
  const match = selected && same(selected) ? selected : names?.find(same);
  const old = match?.id ?? null;
  const original = match && tables.record(old);

  // A type change was confirmed for the selected task, not for a namesake with its own steps.
  if (old !== null && old !== oldId && ((formValues.composition_mode === "steps"
    && original.subtasks?.length) || (original.composition_mode === "steps"
    && (formValues.composition_mode || formValues.subtasks?.length))))
    return say(tr("planning.tasks.recordChanged"));
  const id = old ?? tables.addRecord({ name: final });

  const prepared = SubtaskDrafts.prepare(formValues, tables, final, names);

  if (!prepared.valid) return void new Notice(prepared.problem);
  const resultFields = old === null ? TaskContract.create(prepared.value)
    : TaskContract.update(prepared.value, original);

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
  const record = { ...original, ...patch };

  if (!("variants" in prepared.value) && record.variants) {
    const checked = TaskContract.variants(record.variants, record.current_variant);

    if (!checked.valid) return void new Notice(checked.problem);
  }

  const patches = { [id]: patch };

  if (formValues.pool) return tables.saveRecords(patches) && id;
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
  const treeRecords = tables.familyRecords(id, record);
  tables.replace([], native.map(item => TaskGroup.fromRecord(item.dates, id, treeRecords)));
  if (!inProject && native.some(task => task.isDone)) tables.archiveIfUnused(id, true);
  return id;
}
