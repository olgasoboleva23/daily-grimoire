// Save a task editor's picks only while its original record and native task line still match.
import { Notice } from "obsidian";
import { isProjectTask } from "#/entities/project/index.js";
import {
  taskLine, changeTaskLine, taskContract, saveRecords, taskDatabase,
  writeTask,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record, line }, pick, edited) {
  if (!t.isPool && !edited) return;
  return writeTask(async tables => {
    const { id } = t;
    const result = taskContract.task(pick, record);

    if (!result.valid) return void new Notice(result.problem);
    const patch = result.value;

    if ("pool" in pick) patch.pool = pick.pool || undefined;
    if (t.isPool) {
      if (pick.name) patch.name = pick.name;
      const saved = await saveRecords({ [id]: patch }, { [id]: record }, tables);
      return saved && taskDatabase.undo(tables, isProjectTask);
    }

    const back = taskLine.fromEditor(edited, id);
    patch.name = back.name || t.name;
    return changeTaskLine(t, current => taskLine.withMoveHistory(current, back.line), patch,
      { expected: { line, record }, isProjectTask }, tables);
  });
}
