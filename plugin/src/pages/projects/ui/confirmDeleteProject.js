// Confirm deletion against the current project and tell the page whether to close it.
import { t as tr } from "#/shared/i18n/index.js";
import { readProject } from "#/entities/project/index.js";
import { confirm } from "#/shared/ui/Window/index.ts";
import { deleteProject } from "../scenario/deleteProject.js";

// asked with the project as it is on disk; one changed meanwhile is not deleted (deleteProject)
export async function confirmDeleteProject(key) {
  const before = await readProject(key);

  if (!before) return false;
  const kept = tr("planning.projects.keptOnDelete")
    + (before.cover ? tr("planning.projects.coverToTrash") : "");
  const yes = await confirm(tr("planning.projects.confirmDeleteProject"),
    [{ name: tr("planning.projects.project"), text: before.name },
      { name: tr("planning.projects.kept"), text: kept }]);

  return yes && deleteProject(key, before);
}
