// Delete a task record only when its last use in Master, Pool and Projects is gone.
import { isProjectTask } from "#/entities/project/index.js";
import {
  Task, editTaskLine, masterText, recordsFromDisk, saveTaskRecord, writeTask,
} from "#/entities/task/index.js";
import { MASTER } from "#/shared/config/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";

export async function deleteTaskLine(t) {
  if (!t.isPool) return editTaskLine(t, () => null, { isProjectTask });
  return writeTask(async () => {
    const { id } = t;
    const all = await recordsFromDisk();

    if (!all) return null;
    const record = all[id];

    if (!record?.pool || !RecordOperations.matches(record, t.rec)) {
      say("task record changed, try again");
      return null;
    }

    const items = Task.itemsFrom(MASTER, await masterText());
    const hasLine = items.some(item => Task.of(item).id === id);
    const keepRecord = hasLine || await isProjectTask(id);
    const patch = keepRecord ? { pool: undefined } : null;

    if (!await saveTaskRecord(id, patch, record)) return null;

    const after = keepRecord ? { ...record, ...patch } : undefined;
    const restore = keepRecord ? { pool: true } : record;

    return () => writeTask(() => saveTaskRecord(id, restore, after));
  });
}
