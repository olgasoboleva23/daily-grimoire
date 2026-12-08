// Save a task editor's picks only while its original record and native task line still match.
import { Notice } from "obsidian";
import {
  Task, taskLine, changeTaskLine, taskContract, saveTaskRecord, previousTaskFields, writeTask,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record, line }, pick, edited) {
  if (!t.isPool && !edited) return;
  const { id } = t;
  const result = taskContract.task(pick, record);

  if (!result.valid) return void new Notice(result.problem);
  const patch = result.value;

  if ("pool" in pick) patch.pool = pick.pool || undefined;
  if (t.isPool) {
    if (pick.name) patch.name = pick.name;
    const saved = await writeTask(() => saveTaskRecord(id, patch, record));

    if (saved) return () => writeTask(() => saveTaskRecord(id, previousTaskFields(record, patch),
      { ...record, ...patch }));
    return;
  }

  const back = taskLine.fromEditor(edited, id);

  patch.name = back.name || new Task(line, t.src, record ?? t.rec).name;
  return writeTask(() => changeTaskLine(t, current => taskLine.withMoveHistory(current, back.line),
    patch, { expected: { line, record } }));
}
