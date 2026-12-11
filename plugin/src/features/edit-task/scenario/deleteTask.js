// Delete a task record only when its last use in Master, Pool and Projects is gone.
import { isProjectTask } from "#/entities/project/index.js";
import {
  editTaskLine, saveRecords, writeTask,
} from "#/entities/task/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";

export async function deleteTaskLine(t) {
  if (!t.isPool) return !!await editTaskLine(t, () => null, { isProjectTask });
  return writeTask(async tables => {
    const { id } = t;
    const all = tables.allRecords();

    const record = all[id];

    if (!record?.pool || record.archived || !RecordOperations.matches(record, t.rec)) {
      say("task record changed, try again");
      return false;
    }

    const hasLine = tables.copies(id).length > 0;
    const keepRecord = hasLine || Object.values(all).some(r => r.subtasks?.includes(id))
      || await isProjectTask(id);
    const patch = keepRecord ? { pool: undefined } : null;

    return saveRecords({ [id]: patch }, { [id]: record }, tables);
  });
}
