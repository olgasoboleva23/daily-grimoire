// Plans belong to the calendar. Archiving preserves all closed rows, including child history.
import { eq } from "drizzle-orm";
import { t as tr } from "#/shared/i18n/index.js";
import { isDate } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { task_occurrences as occurrences, task_subtasks } from "#/shared/db/index.js";
import { TaskOperations } from "./task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { withSubtasks } from "../model/taskGroup.js";
import { TasksPluginLine } from "../model/tasksPluginLine.js";

const changed = () => say(tr("planning.tasks.taskChanged"));

export const archiveChoices = task => TaskOperations.read(tables => {
  const eligible = [], kept = [];

  for (const id of task.rec.subtasks ?? []) {
    const child = tables.record(id);

    if (!child || child.archived) continue;
    if (tables.canArchive(id, task.id)) eligible.push(id);
    else kept.push(child.name);
  }

  return { eligible, kept };
});

export const archiveTask = (t, children = []) => TaskOperations.transaction(tables => {
  const record = tables.record(t.id);

  if (!record || record.archived || !RecordOperations.matches(record, t.rec)) return changed();
  for (const root of TaskOccurrence.copies(t.id)) {
    if (root.completed_on || root.skipped_on) continue;
    const family = tables.descendants(root.id);
    const removed = new Set(family.filter(r => !r.completed_on && !r.skipped_on).map(r => r.id));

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

export const restoreTask = (t, date) => TaskOperations.transaction(tables => {
  const record = tables.record(t.id);

  if (!record?.archived || !RecordOperations.matches(record, t.rec)) return changed();
  if (date !== null && !isDate(date)) return say(tr("planning.tasks.chooseDay"));
  const { archived, ...restored } = record;

  tables.setRecord(t.id, restored, record);
  if (date) {
    const line = TasksPluginLine.format(t.id, { date }, record.recurrence_rule);

    tables.replace([], withSubtasks(line, t.id, tables.allRecords()));
  }

  return true;
});

export const deleteArchived = t => TaskOperations.transaction(tables => {
  const record = tables.record(t.id);

  if (!record?.archived || !RecordOperations.matches(record, t.rec)) return changed();
  for (const row of TaskOccurrence.copies(t.id))
    TaskOccurrence.updateTable().set({ parent: null }).where(eq(occurrences.parent, row.id)).run();
  TaskOccurrence.delete().where(eq(occurrences.task_id, t.id)).run();
  TaskSubtask.delete().where(eq(task_subtasks.child_id, t.id)).run();
  tables.unlinkProjects(t.id);
  tables.setRecord(t.id, null, record);
  return true;
}, ["tasks", "projects", "goals"]);
