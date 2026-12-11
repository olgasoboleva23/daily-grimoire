// Resolve form-only child records when the parent is saved, against current IDs and names.
import { Task } from "./task.js";
import * as contract from "../contract/task.js";
import { fail, ok } from "#/shared/lib/check.js";

export class SubtaskDrafts {
  records = {};
  get absent() { return Object.fromEntries(Object.keys(this.records).map(id => [id, undefined])); }

  prepare(pick, all, items, parentId, parentName) {
    if (!pick.subtasks?.some(child => typeof child !== "string")) return ok(pick);
    const known = new Map(Object.entries(all));
    known.set(parentId, { name: parentName });
    const ids = [];

    for (const child of pick.subtasks) {
      if (typeof child === "string") {
        ids.push(child);
        continue;
      }

      const name = child.name?.trim();

      if (!name || !contract.hasRequiredFields(child) || child.subtasks?.length)
        return fail("Проверьте название, сложность и сферу новой подзадачи.");
      const sameName = rec => !rec.archived && Task.nameKey(rec.name ?? "") === Task.nameKey(name);

      if ([...known.values()].some(sameName))
        return fail(`«${name}» уже существует. Выберите задачу по названию.`);
      const fields = contract.task(child);

      if (!fields.valid) return fields;
      const id = Task.newId(known, items);
      this.records[id] = { ...fields.value, name, goal: null };
      known.set(id, this.records[id]);
      ids.push(id);
    }

    return ok({ ...pick, subtasks: ids });
  }
}
