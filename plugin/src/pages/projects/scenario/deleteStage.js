// Delete a confirmed stage, keep its journal, and optionally remove its exclusive undated tasks.
import { t as tr } from "#/shared/i18n/index.js";
import { Project } from "#/entities/project/index.js";
import { Notice } from "obsidian";
import { isProjectTask, removeStageRecord } from "#/entities/project/index.js";
import { removeUndatedLines } from "#/entities/task/index.js";
import { retarget } from "../operation/journal.js";

export async function deleteStage(key, before, { deleteTasks }) {
  const candidates = await Project.transaction(() => {
    const result = removeStageRecord(key, before, deleteTasks);

    if (result) retarget(before.id, key);
    return result;
  }, ["projects", "projectNotes"]);

  if (!candidates) return false;
  if (candidates.size) {
    try {
      await removeUndatedLines(candidates, isProjectTask);
    } catch (error) {
      new Notice(tr("planning.projects.stageTasksFailed"));
      throw error;
    }
  }

  return true;
}
