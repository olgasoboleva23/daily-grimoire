// Save a task editor's picks only while its original record and native task line still match.
import { Notice } from "obsidian";
import { isProjectTask } from "#/entities/project/index.js";
import {
  SubtaskDrafts, TasksPluginLine, changeTaskLine, taskContract, saveRecords,
  TaskOperations,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record, line }, pick, edited) {
  if (!t.isPool && !edited) return;
  return TaskOperations.transaction(tables => {
    const { id } = t;
    const name = t.isPool ? pick.name || t.name : TasksPluginLine.fromEditor(edited, id).name || t.name;
    const prepared = SubtaskDrafts.prepare(pick, tables, name);

    if (!prepared.valid) return void new Notice(prepared.problem);
    pick = prepared.value;

    const result = taskContract.task(pick, record);

    if (!result.valid) return void new Notice(result.problem);
    const patch = result.value;

    if ("pool" in pick) patch.pool = pick.pool || undefined;
    if (t.isPool) {
      if (pick.name) patch.name = pick.name;
      const saved = saveRecords({ [id]: patch }, { [id]: record }, tables);

      return saved && tables.changes.capture(tables, isProjectTask);
    }

    const back = TasksPluginLine.fromEditor(edited, id);
    patch.name = name;
    return changeTaskLine(t, current => TasksPluginLine.withMoveHistory(current, back.line), patch,
      { expected: { line, record }, isProjectTask }, tables);
  });
}
