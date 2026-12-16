// Plans belong to the calendar. Archiving preserves all closed rows, including child history.
import { eq } from "drizzle-orm";
import { TaskContract } from "../contract/task.js";
import { say } from "#/shared/ui/notice.js";
import { task_occurrences as occurrences, task_subtasks } from "#/shared/db/index.js";
import { TaskOperations } from "./task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { TaskGroup } from "../model/taskGroup.js";

class ArchiveOperations {
  static archiveChoices = task => TaskOperations.read(tables => {
    const eligible = [], kept = [];

    for (const id of task.record.subtasks ?? []) {
      const child = tables.record(id);

      if (!child || child.archived) continue;
      if (tables.canArchive(id, task.id)) eligible.push(id);
      else kept.push(child.name);
    }

    return { eligible, kept };
  });

  static archiveTask = (target, children = []) => TaskOperations.transaction(tables => {
    const t = target.task ?? target;
    const record = tables.record(t.id);
    const check = TaskContract.archive(record, t.record, { archived: false });

    if (!check.valid) return say(check.problem);
    for (const root of TaskOccurrence.copies(t.id)) {
      if (!TaskOccurrence.isOpen(root)) continue;
      const family = tables.descendants(root.id);
      const removed = new Set(family.filter(TaskOccurrence.isOpen).map(r => r.id));

      for (const row of family) {
        if (removed.has(row.id)) TaskOccurrence.delete().where(eq(occurrences.id, row.id)).run();
        else if (removed.has(row.parent)) TaskOccurrence.update(row.id, { parent: null });
      }
    }

    tables.setRecord(t.id, { ...record, archived: true }, record);
    for (const id of children)
      if (record.subtasks?.includes(id)) tables.archiveIfUnused(id);
    return true;
  });

  static restoreTask = (t, date) => TaskOperations.transaction(tables => {
    const record = tables.record(t.id);
    const check = TaskContract.archive(record, t.record, { archived: true, date });

    if (!check.valid) return say(check.problem);
    const { archived, ...restored } = record;

    tables.setRecord(t.id, restored, record);
    if (date) tables.replace([], [TaskGroup.fromRecord({ date }, t.id, tables.allRecords())]);
    return true;
  });

  static deleteArchived = t => TaskOperations.transaction(tables => {
    const record = tables.record(t.id);
    const check = TaskContract.archive(record, t.record, { archived: true });

    if (!check.valid) return say(check.problem);
    for (const row of TaskOccurrence.copies(t.id))
      TaskOccurrence.updateTable().set({ parent: null })
        .where(eq(occurrences.parent, row.id)).run();
    TaskOccurrence.delete().where(eq(occurrences.task_id, t.id)).run();
    TaskSubtask.delete().where(eq(task_subtasks.child_id, t.id)).run();
    tables.unlinkProjects(t.id);
    tables.setRecord(t.id, null, record);
    return true;
  }, ["tasks", "projects", "goals"]);
}

export const { archiveChoices, archiveTask, restoreTask, deleteArchived } = ArchiveOperations;
