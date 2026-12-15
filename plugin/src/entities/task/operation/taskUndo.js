// Only the definitions and calendar rows touched by one action belong to its undo.
import isEqual from "lodash/isEqual.js";
import { eq } from "drizzle-orm";
import { task_occurrences as occurrences } from "#/shared/db/index.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { TaskDefinition } from "../model/taskDefinition.js";

export class TaskUndo {
  records = new Map();
  rows = new Map();

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  capture(operations, checkProject) {
    const records = [...this.records].map(([id, before]) => [id, before, operations.record(id)]);
    const rows = [...this.rows].map(([id, before]) => [id, before, TaskOccurrence.find(id)]);
    const signature = row => row &&
      [row.task_id, row.date, row.completed_on, row.skipped_on, row.parent];

    const restore = () => {
      const changed = new Map(records.map(([id, before]) => [id, before]));

      for (const [id, before, after] of records) {
        if (!isEqual(operations.record(id), after)) return false;
        if (!before && (operations.referencedBy(id).some(owner =>
          !changed.has(owner) || changed.get(owner)?.subtasks?.includes(id))
          || checkProject && checkProject(id)
          || TaskOccurrence.copies(id)
            .some(row => !rows.some(([key]) => key === row.id)))) return false;
      }

      for (const [id, before, after] of rows) {
        if (before && !before.completed_on && !before.skipped_on && !changed.has(before.task_id)
          && operations.record(before.task_id)?.archived) return false;
        const current = TaskOccurrence.find(id);

        if (!isEqual(signature(current), signature(after))) return false;
        if (current && operations.children(id).some(row => !rows.some(([key]) => key === row.id)))
          return false;
      }

      for (const [id] of rows)
        TaskOccurrence.delete().where(eq(occurrences.id, id)).run();
      for (const [, before, after] of rows) {
        if (!before) continue;
        TaskOccurrence.insert().values({ ...before,
          position: after?.position ?? before.position }).run();
      }

      for (const [id, before] of records) operations.setRecord(id, before);
      return true;
    };

    let done = false;

    return async () => {
      if (done) return false;
      const restored = await TaskDefinition.transaction(() => !done && restore());

      if (restored) done = true;
      return restored;
    };
  }
}
