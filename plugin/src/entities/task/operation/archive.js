// Archive the open occurrences as native Tasks blocks. Closed descendants remain in history.
import { isDate, todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { Task } from "../model/task.js";
import { writeTask } from "./changeTaskLine.js";
import { withSubtasks } from "../model/taskGroup.js";
import * as taskLine from "../model/taskLine.js";

const changed = () => say("task changed, try again");

export const archiveTask = t => writeTask(tables => {
  const record = tables.record(t.id);
  if (!record || record.archived || !RecordOperations.matches(record, t.rec)) return changed();
  const open = tables.copies(t.id).filter(row => row.status === " ");
  if (t.isPool ? !record.pool : !open.some(row =>
    row.id === t.src.dbId && row.raw.trimStart() === t.line.trimStart())) return changed();
  const archived = [];
  for (const row of open) {
    const block = tables.descendants(row.id);
    const indent = row.raw.length - row.raw.trimStart().length;
    archived.push(block.filter(r => r.status === " ").map(r => r.raw.slice(indent)).join("\n"));
    tables.replace(block, block.filter(r => r.status !== " ").map(r => r.raw.trimStart()));
  }
  tables.setRecord(t.id, { ...record, archived });
  return true;
});

export const restoreTask = (t, when) => writeTask(tables => {
  const record = tables.record(t.id);
  if (!t.isArchived || !RecordOperations.matches(record, t.rec)) return changed();
  const { archived, ...restored } = record, count = archived.length || 1;
  const days = Array.isArray(when) ? when : when === null ? Array(count).fill(null) : [when];
  if (days.length !== count || days.some(day => day !== null && !isDate(day)))
    return say("Choose a day or leave each copy without a date");
  const blocks = archived.map((block, i) => block.split("\n")
    .map(line => taskLine.setDue(taskLine.pause(line), days[i])));
  if (!archived.length && days[0]) blocks.push(withSubtasks(
    taskLine.setDue(taskLine.create(t.id, todayYmd()), days[0]), tables.allRecords()).split("\n"));
  tables.replace([], blocks.flat());
  tables.setRecord(t.id, restored);
  return true;
});
