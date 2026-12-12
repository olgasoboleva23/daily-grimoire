// Archive open occurrences in place. Closed descendants remain in history.
import { t as tr } from "#/shared/i18n/index.js";
import { isDate, todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { TaskEdit } from "./taskEdit.js";
import { withSubtasks } from "../model/taskGroup.js";
import * as taskLine from "../model/taskLine.js";

const changed = () => say(tr("planning.tasks.taskChanged"));

export const archiveTask = t => TaskEdit.transaction(tables => {
  const record = tables.record(t.id);

  if (!record || record.archived || !RecordOperations.matches(record, t.rec)) return changed();
  const open = tables.copies(t.id).filter(row => row.status === " ");

  if (t.isPool ? !record.pool : !open.some(row =>
    row.id === t.src.dbId && row.raw.trimStart() === t.line.trimStart())) return changed();
  for (const root of open) {
    const block = tables.descendants(root.id);
    const indent = root.raw.length - root.raw.trimStart().length;
    const openIds = new Set(block.filter(row => row.status === " ").map(row => row.id));

    for (const row of block) {
      const archived = openIds.has(row.id);
      let parent = null;

      if (archived && row.id !== root.id) parent = openIds.has(row.parent) ? row.parent : root.id;
      tables.updateOccurrence(row, {
        archived, parent, raw: archived ? row.raw.slice(indent) : row.raw.trimStart(),
      });
    }
  }

  tables.setRecord(t.id, { ...record, archived: [] });
  return true;
});

export const restoreTask = (t, when) => TaskEdit.transaction(tables => {
  const record = tables.record(t.id);

  if (!t.isArchived || !RecordOperations.matches(record, t.rec)) return changed();
  const { archived, ...restored } = record, count = archived.length || 1;
  const days = Array.isArray(when) ? when : when === null ? Array(count).fill(null) : [when];

  if (days.length !== count || days.some(day => day !== null && !isDate(day)))
    return say(tr("planning.tasks.chooseDay"));
  for (const [i, block] of tables.archivedCopies(t.id).entries()) {
    for (const row of block) tables.updateOccurrence(row, {
      archived: false, parent: row.parent, raw: taskLine.setDue(taskLine.pause(row.raw), days[i]),
    });
  }

  if (!archived.length && days[0]) tables.replace([], withSubtasks(
    taskLine.setDue(taskLine.create(t.id, todayYmd()), days[0]), t.id, tables.allRecords()));
  tables.setRecord(t.id, restored);
  return true;
});
