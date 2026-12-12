// Delete a confirmed stage, keep its journal, and optionally remove its exclusive undated tasks.
import { Project } from "#/entities/project/index.js";
import { Notice } from "obsidian";
import { isProjectTask, removeStageRecord } from "#/entities/project/index.js";
import { removeUndatedLines } from "#/entities/task/index.js";
import { retarget } from "../operation/journal.js";

export async function deleteStage(key, before, { deleteTasks }) {
  const candidates = await Project.transaction(transaction => {
    const result = removeStageRecord(transaction, key, before, deleteTasks);

    if (result) retarget(transaction, before.id, key);
    return result;
  }, ["projects", "projectNotes"]);

  if (!candidates) return false;
  if (candidates.size) {
    try {
      await removeUndatedLines(candidates, isProjectTask);
    } catch (error) {
      new Notice("Этап удалён, но удалить открытые задачи без даты не удалось.");
      throw error;
    }
  }

  return true;
}
