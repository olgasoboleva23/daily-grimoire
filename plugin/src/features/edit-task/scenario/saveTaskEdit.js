// Save a task editor's picks only while its original record and native task line still match.
import { Notice } from "obsidian";
import {
  Task, taskLine, changeTaskLine, taskContract, saveTaskRecord, writeTask,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record, line }, pick, edited) {
  if (!t.isPool && !edited) return;
  const { id } = t;
  const result = taskContract.task(pick);

  if (!result.valid) return void new Notice(result.problem);
  const patch = result.value;

  if ("pool" in pick) patch.pool = pick.pool || undefined;
  if (t.isPool) {
    if (pick.name) patch.name = pick.name;
    await writeTask(() => saveTaskRecord(id, patch, record));
    return;
  }

  const back = taskLine.fromEditor(edited, id);

  patch.name = back.name || new Task(line, t.src, record ?? t.rec).name;
  await writeTask(() => changeTaskLine(t, () => back.line, patch, { expected: { line, record } }));
}
