// Delete a confirmed stage, keep its journal, and optionally remove its exclusive undated tasks.
import { Collection } from "#/shared/db/collection.js";
import { Notice } from "obsidian";
import { isProjectTask, removeStageRecord } from "#/entities/project/index.js";
import { removeUndatedLines } from "#/entities/task/index.js";
import { retarget } from "../operation/journal.js";

export async function deleteStage(key, index, before, { deleteTasks }) {
  const candidates = await Collection.write(["projects", "projectNotes"], ({ orm }) => {
    const result = removeStageRecord(orm, key, index, before, deleteTasks);

    if (result) retarget(orm, before.id, key);
    return result;
  });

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
