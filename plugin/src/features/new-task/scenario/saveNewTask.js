// Create a task record and its native line together, with stale checks and rollback.
import { isProjectTask } from "#/entities/project/index.js";
import { say } from "#/shared/ui/notice.js";
import { Notice } from "obsidian";
import {
  Task, SubtaskDrafts, taskLine, VariantProblem, taskDatabase,
  saveRecords, taskContract, withSubtasks, writeTask,
} from "#/entities/task/index.js";

// Reuse a matching definition by name. A Pool entry needs only a definition.
// A dated task saves its occurrences and any new child definitions in the same transaction.
export const saveNewTask = (...args) => writeTask(tables => saveNew(tables, ...args));

async function saveNew(tables, name, pick, result, oldId = null, onSaved) {
  const parsed = tables.allRecords();
  const final = new Task(result.split("\n", 1)[0]).words || name;
  const same = id => !parsed[id]?.archived &&
    Task.nameKey(parsed[id]?.name ?? "") === Task.nameKey(final);
  const old = same(oldId) ? oldId : Object.keys(parsed).map(Number).find(same) ?? null;
  const id = old ?? tables.addRecord();
  const back = taskLine.fromEditor(result, id);

  const prepared = SubtaskDrafts.prepare(pick, tables, final);

  if (!prepared.valid) return void new Notice(prepared.problem);
  const resultFields = taskContract.task(prepared.value, parsed[id]);

  if (!resultFields.valid) return void new Notice(resultFields.problem);
  const patch = {
    ...old ? {} : { goal: null },
    ...resultFields.value, name: final, ...pick.pool ? { pool: true } : {},
  };
  const record = { ...parsed[id], ...patch };
  const checked = taskContract.variants(record.variants ?? [], record.current_variant);

  if (!checked.valid) return void new Notice(checked.problem);
  const patches = { [id]: patch };
  const saved = () => {
    if (onSaved) onSaved(taskDatabase.undo(tables, isProjectTask));
    return id;
  };

  if (pick.pool) return await saveRecords(patches, null, tables) && saved();
  let variant;

  try {
    variant = new Task(taskLine.create(id, ""), { id }, record)
      .nextVariantAfter(back.line, tables.copies(id));
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    return void say(error.message);
  }

  if (variant !== null) patch.current_variant = variant;
  if (!await saveRecords(patches, null, tables)) return false;
  const treeRecords = tables.allRecords();
  tables.replace([], back.line.split("\n").flatMap(line => withSubtasks(line, id, treeRecords)));
  return saved();
}
