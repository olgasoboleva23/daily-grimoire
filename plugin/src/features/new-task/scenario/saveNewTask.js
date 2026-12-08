// Create a task record and its native line together, with stale checks and rollback.
import { undoCreation } from "./undoCreation.js";
import { say } from "#/shared/ui/notice.js";
import { Notice } from "obsidian";
import { MASTER } from "#/shared/config/index.js";
import {
  Task, taskLine, VariantProblem, appendTaskRecord, masterText, recordsFromDisk, saveTaskRecord,
  taskContract, withSubtasks, writeTask,
} from "#/entities/task/index.js";

// A new task from the New task command: `name` (a past task's, or a typed one), the window's
// picks, the Tasks dialog's result line. The name is the dialog's (its words may have been changed
// there). A past task (`oldId`) whose name is unchanged (case and spaces aside) reuses its id and
// record, and so does a name some record already has; any other name is a new task: a new id and
// a record. To the pool (pick.pool): a record with pool: true, no line; else the line (id, dates)
// on top of Master.md (false when Master.md is missing). One save at a time, the ids worked out
// from tasks.json and Master.md as they are on disk now (the store sees a write a moment later), so
// two saves at once never get one id.
export const saveNewTask = (...args) => writeTask(() => saveNew(...args));

async function saveNew(name, pick, result, oldId = null, onSaved) {
  const parsed = await recordsFromDisk();

  if (!parsed) return;
  const records = new Map(Object.entries(parsed));
  const text = await masterText();
  const tasks = Task.itemsFrom(MASTER, text);
  const final = taskLine.fromEditor(result, "t0").name || name;
  const same = id => !records.get(id)?.archived &&
    Task.nameKey(records.get(id)?.name ?? "") === Task.nameKey(final);
  const old = same(oldId) ? oldId : [...records.keys()].find(same) ?? null;
  const id = old ?? Task.newId(records, tasks);
  const back = taskLine.fromEditor(result, id);

  const resultFields = taskContract.task(pick, records.get(id));

  if (!resultFields.valid) return void new Notice(resultFields.problem);
  const patch = {
    ...old ? {} : { goal: null },
    ...resultFields.value, name: final, ...pick.pool ? { pool: true } : {},
  };
  const record = { ...records.get(id), ...patch };
  const checked = taskContract.variants(record.variants ?? [], record.currVariant);

  if (!checked.valid) return void new Notice(checked.problem);
  const saved = (line) => {
    if (onSaved) {
      const lines = text.split("\n");
      const previous = tasks.filter(item => Task.of(item).id === id).map(item => lines[item.line]);
      onSaved(undoCreation(id, records.get(id), patch, line, previous));
    }

    return id;
  };

  if (pick.pool) return await saveTaskRecord(id, patch, records.get(id)) && saved(null);
  let variant;

  try {
    variant = new Task(taskLine.create(id, ""), null, record)
      .nextVariantAfter(back.line, tasks.map(t => Task.of(t).line));
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    return void say(error.message);
  }

  if (variant !== null) patch.currVariant = variant;
  const treeRecords = { ...parsed, [id]: record };
  const lines = back.line.split("\n").map(line => withSubtasks(line, treeRecords)).join("\n");
  const appended = await appendTaskRecord(lines, id, patch, records.get(id));

  return appended && saved(lines);
}
