// Resolve form-only child records when the parent is saved, against current IDs and names.
import { t as tr } from "#/shared/i18n/index.js";
import { Task } from "./task.js";
import * as contract from "../contract/task.js";
import { fail, ok } from "#/shared/lib/check.js";

export class SubtaskDrafts {
  static prepare(pick, tables, parentName) {
    if (!pick.subtasks?.some(child => typeof child !== "number")) return ok(pick);
    const known = Object.values(tables.allRecords());
    known.push({ name: parentName });
    const ids = [];

    for (const child of pick.subtasks) {
      if (typeof child === "number") {
        ids.push(child);
        continue;
      }

      const name = child.name?.trim();

      if (!name || !contract.hasRequiredFields(child) || child.subtasks?.length)
        return fail(tr("planning.tasks.checkSubtask"));
      const sameName = rec => !rec.archived && Task.nameKey(rec.name ?? "") === Task.nameKey(name);

      if (known.some(sameName))
        return fail(tr("planning.tasks.duplicateSubtask", { name }));
      const fields = contract.task(child);

      if (!fields.valid) return fields;
      const record = { ...fields.value, name };
      ids.push(tables.addRecord(record));
      known.push(record);
    }

    return ok({ ...pick, subtasks: ids });
  }
}
