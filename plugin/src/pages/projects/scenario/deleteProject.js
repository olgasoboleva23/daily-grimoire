// Delete a confirmed project, its own journal entries and its unused cover.
import { removeProjectRecord, trashProjectCover } from "#/entities/project/index.js";
import { removeOwned } from "../operation/journal.js";

// Check the snapshot from the confirmation and keep covers referenced by another project.
export async function deleteProject(key, before, trash) {
  const removed = await removeProjectRecord(key, before);

  if (!removed) return false;
  await removeOwned(key);
  await trashProjectCover(removed.unusedCover, trash);
  return true;
}
