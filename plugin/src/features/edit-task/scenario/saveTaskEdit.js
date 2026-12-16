// Save a task editor's picks only while its original record and calendar dates still match.
import { Notice } from "obsidian";
import { isProjectTask } from "#/entities/project/index.js";
import {
  SubtaskDrafts, Task, TasksPluginLine, taskContract, TaskOperations,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record }, pick, edited) {
  if (!t.isPool && !edited) return;
  return TaskOperations.transaction(tables => {
    const { id } = t.task ?? t;
    const items = edited ? TasksPluginLine.parse(edited) : [];
    const name = t.isPool ? pick.name || record.name : items[0]?.words || record.name;
    const prepared = SubtaskDrafts.prepare(pick, tables, name);

    if (!prepared.valid) return void new Notice(prepared.problem);
    pick = prepared.value;

    const result = taskContract.task(pick);

    if (!result.valid) return void new Notice(result.problem);
    const patch = Task.editedFields(result.value, record);

    if ("pool" in pick) patch.pool = pick.pool || undefined;
    if (t.isPool) {
      if (pick.name) patch.name = pick.name;
      const saved = tables.saveRecords({ [id]: patch }, { [id]: record });

      return saved && tables.changes.capture(isProjectTask);
    }

    patch.name = name;
    const plan = items.find(item => item.isOpen);

    if (plan && t.parentId == null && !t.isDone && !t.isSkipped)
      patch.recurrence_rule = plan.rule ?? undefined;
    return tables.change(t, row => TaskOperations.move(row, items.map(item => item.dates)),
      patch, { expected: { record }, isProjectTask });
  });
}
