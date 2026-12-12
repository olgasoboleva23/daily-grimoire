// Delete a confirmed project, its own journal entries and its unused cover.
import { Project } from "#/entities/project/index.js";
import { removeProjectRecord, trashProjectCover } from "#/entities/project/index.js";
import { removeOwned } from "../operation/journal.js";

// Check the snapshot from the confirmation and keep covers referenced by another project.
export async function deleteProject(key, before, trash) {
  const removed = await Project.transaction(transaction => {
    const result = removeProjectRecord(transaction, key, before);

    if (result) removeOwned(transaction, key);
    return result;
  }, ["projects", "projectNotes"]);

  if (!removed) return false;
  await trashProjectCover(removed.unusedCover, trash);
  return true;
}
