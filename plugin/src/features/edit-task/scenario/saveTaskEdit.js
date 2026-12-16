// Save a task editor's picks only while its original record and calendar dates still match.
import { Notice } from "obsidian";
import { isProjectTask } from "#/entities/project/index.js";
import {
  SubtaskDrafts, TasksPluginLine, TaskContract, TaskOperations,
} from "#/entities/task/index.js";

export async function saveTaskEdit(t, { record }, formValues, edited) {
  if (!t.isPool && !edited) return;
  return TaskOperations.transaction(tables => {
    const { id } = t.task ?? t;
    const items = edited ? TasksPluginLine.parse(edited) : [];
    const name = t.isPool ? formValues.name || record.name : items[0]?.words || record.name;
    const prepared = SubtaskDrafts.prepare(formValues, tables, name);

    if (!prepared.valid) return void new Notice(prepared.problem);
    const result = TaskContract.update(prepared.value, record);

    if (!result.valid) return void new Notice(result.problem);
    const patch = result.value;

    if ("pool" in formValues) patch.pool = formValues.pool || undefined;
    if (t.isPool) {
      if (formValues.name) patch.name = formValues.name;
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
