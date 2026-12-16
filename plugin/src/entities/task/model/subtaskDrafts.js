// Resolve form-only child records when the parent is saved, against current IDs and names.
import { TaskContract } from "../contract/task.js";
import { ok } from "#/shared/lib/check.js";

export class SubtaskDrafts {
  static prepare(formValues, tables, parentName, names = undefined) {
    if (!formValues.subtasks?.some(child => typeof child !== "number")) return ok(formValues);
    const known = [...(names ?? tables.activeNames()), { name: parentName }];
    const ids = [];

    for (const child of formValues.subtasks) {
      if (typeof child === "number") {
        ids.push(child);
        continue;
      }

      const result = TaskContract.subtask(child, known);

      if (!result.valid) return result;
      const record = result.value;
      ids.push(tables.addRecord(record));
      known.push(record);
    }

    return ok({ ...formValues, subtasks: ids });
  }
}
