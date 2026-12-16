// Only the definitions and calendar rows touched by one action belong to its undo.
import { TaskContract } from "../contract/task.js";
import { eq } from "drizzle-orm";
import { task_occurrences as occurrences } from "#/shared/db/index.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { Task } from "../model/task.js";

export class TaskUndo {
  constructor(operations) { this.operations = operations; }

  records = new Map();
  rows = new Map();

  remember(id, before) {
    if (!this.records.has(id)) this.records.set(id, before);
  }

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  capture(checkProject) {
    const { operations } = this;
    const records = [...this.records].map(([id, before]) => [id, before, operations.record(id)]);
    const rows = [...this.rows].map(([id, before]) => [id, before, TaskOccurrence.find(id)]);

    const restore = () => {
      for (const [id, before, after] of records) {
        const links = before ? null : {
          taskId: id, owners: operations.referencedBy(id),
          inProject: checkProject?.(id),
          copies: TaskOccurrence.copies(id),
        };

        if (!TaskContract.canUndoTask(this, operations.record(id), after, links)) return false;
      }

      for (const [id, before, after] of rows) {
        const current = TaskOccurrence.find(id);
        const children = current ? operations.children(id) : [];
        const archived = before && !this.records.has(before.task_id)
          && Task.find(before.task_id)?.is_archived;

        if (!TaskContract.canUndoOccurrence(this, before, after, current, children, archived))
          return false;
      }

      for (const [id, before, after] of rows) {
        if (!before) TaskOccurrence.delete().where(eq(occurrences.id, id)).run();
        else if (!after) TaskOccurrence.insert().values(before).run();
        else {
          const { parent, date, completed_on, skipped_on } = before;
          const fields = { parent, date, completed_on, skipped_on };

          if (before.date !== after.date) fields.day_position = before.day_position;
          TaskOccurrence.updateChanged(id, fields, after);
        }
      }

      for (const [id, before, after] of records) operations.setRecord(id, before, after);
      return true;
    };

    const scope = records.some(([, before]) => !before)
      ? ["tasks", "projects", "goals", "food-settings"] : Task.scope;
    let done = false;

    return async () => {
      if (done) return false;
      const restored = await Task.transaction(() => !done && restore(), scope)
        .catch(operations.writeError);

      if (restored) done = true;
      return restored;
    };
  }
}
