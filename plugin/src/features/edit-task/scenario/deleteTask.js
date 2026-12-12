// Delete a task record only when its last occurrence, Pool entry and project link are gone.
import { t as tr } from "#/shared/i18n/index.js";
import { isProjectTask } from "#/entities/project/index.js";
import {
  editTaskLine, saveRecords, TaskEdit,
} from "#/entities/task/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";

export async function deleteTaskLine(t) {
  if (!t.isPool) return !!await editTaskLine(t, () => null, { isProjectTask });
  return TaskEdit.transaction(tables => {
    const { id } = t;
    const record = tables.record(id);

    if (!record?.pool || record.archived || !RecordOperations.matches(record, t.rec)) {
      say(tr("planning.tasks.recordChanged"));
      return false;
    }

    const hasLine = tables.copies(id, { includeArchived: true }).length > 0;
    const keepRecord = hasLine || tables.referencedBy(id).length
      || isProjectTask(id);
    const patch = keepRecord ? { pool: undefined } : null;

    return saveRecords({ [id]: patch }, { [id]: record }, tables);
  });
}
