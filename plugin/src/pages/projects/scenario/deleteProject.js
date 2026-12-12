// Delete a confirmed project, its own journal entries and its unused cover.
import { Collection } from "#/shared/db/collection.js";
import { removeProjectRecord, trashProjectCover } from "#/entities/project/index.js";
import { removeOwned } from "../operation/journal.js";

// Check the snapshot from the confirmation and keep covers referenced by another project.
export async function deleteProject(key, before, trash) {
  const removed = await Collection.write(["projects", "projectNotes"], ({ orm }) => {
    const result = removeProjectRecord(orm, key, before);

    if (result) removeOwned(orm, key);
    return result;
  });

  if (!removed) return false;
  await trashProjectCover(removed.unusedCover, trash);
  return true;
}
