// Delete the stage, retarget its journal and optionally archive unused tasks atomically.
import { Project, removeStageRecord } from "#/entities/project/index.js";
import { TaskOperations } from "#/entities/task/index.js";
import { retarget } from "../operation/journal.js";

export function deleteStage(key, before, { deleteTasks }) {
  return Project.transaction(() => {
    const candidates = removeStageRecord(key, before, deleteTasks);

    if (!candidates) return false;
    retarget(before.id, key);
    const edit = new TaskOperations();

    for (const id of candidates) edit.archiveIfUnused(id);
    return true;
  }, ["projects", "projectNotes", "tasks"]);
}
