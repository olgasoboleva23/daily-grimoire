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
  const records = new Map(Object.entries(parsed));
  const tasks = tables.items();
  const final = taskLine.fromEditor(result, "t0").name || name;
  const same = id => !records.get(id)?.archived &&
    Task.nameKey(records.get(id)?.name ?? "") === Task.nameKey(final);
  const old = same(oldId) ? oldId : [...records.keys()].find(same) ?? null;
  const id = old ?? Task.newId(records, tasks);
  const back = taskLine.fromEditor(result, id);

  const drafts = new SubtaskDrafts();
  const prepared = drafts.prepare(pick, parsed, tasks, id, final);

  if (!prepared.valid) return void new Notice(prepared.problem);
  const resultFields = taskContract.task(prepared.value, records.get(id));

  if (!resultFields.valid) return void new Notice(resultFields.problem);
  const patch = {
    ...old ? {} : { goal: null },
    ...resultFields.value, name: final, ...pick.pool ? { pool: true } : {},
  };
  const record = { ...records.get(id), ...patch };
  const checked = taskContract.variants(record.variants ?? [], record.current_variant);

  if (!checked.valid) return void new Notice(checked.problem);
  const patches = { ...drafts.records, [id]: patch };
  const expected = { ...drafts.absent, [id]: records.get(id) };
  const saved = () => {
    if (onSaved) onSaved(taskDatabase.undo(tables, isProjectTask));
    return id;
  };
  if (pick.pool) return await saveRecords(patches, expected, tables) && saved();
  let variant;

  try {
    variant = new Task(taskLine.create(id, ""), null, record)
      .nextVariantAfter(back.line, tasks.map(t => Task.of(t).line));
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    return void say(error.message);
  }

  if (variant !== null) patch.current_variant = variant;
  const treeRecords = { ...parsed, ...drafts.records, [id]: record };
  const lines = back.line.split("\n").map(line => withSubtasks(line, treeRecords)).join("\n");
  if (!await saveRecords(patches, expected, tables)) return false;
  tables.replace([], lines.split("\n"));
  return saved();
}
