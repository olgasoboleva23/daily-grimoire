// Plans belong to the calendar. Archiving preserves all closed rows, including child history.
import { eq, inArray } from "drizzle-orm";
import { TaskContract } from "../contract/task.js";
import { say } from "#/shared/ui/notice.js";
import { task_occurrences as occurrences } from "#/shared/db/index.js";
import { TaskOperations } from "./task.js";
import { Task } from "../model/task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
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
      const open = tables.descendants(root.id).filter(TaskOccurrence.isOpen);

      TaskOccurrence.delete().where(inArray(occurrences.id, open.map(row => row.id))).run();
    }

    Task.update(t.id, { is_archived: true });
    for (const id of children)
      if (record.subtasks?.includes(id)) tables.archiveIfUnused(id);
    return true;
  });

  static restoreTask = (t, date) => TaskOperations.transaction(tables => {
    const record = tables.record(t.id);
    const check = TaskContract.archive(record, t.record, { archived: true, date });

    if (!check.valid) return say(check.problem);
    Task.update(t.id, { is_archived: false });
    if (date) {
      const records = tables.familyRecords(t.id, record);

      tables.replace([], [TaskGroup.fromRecord({ date }, t.id, records)]);
    }

    return true;
  });

  static deleteArchived = t => TaskOperations.transaction(tables => {
    const record = tables.record(t.id);
    const check = TaskContract.archive(record, t.record, { archived: true });

    if (!check.valid) return say(check.problem);
    TaskOccurrence.delete().where(eq(occurrences.task_id, t.id)).run();
    tables.setRecord(t.id, null, record);
    return true;
  }, ["tasks", "projects", "goals", "food-settings"]);
}

export const { archiveChoices, archiveTask, restoreTask, deleteArchived } = ArchiveOperations;
