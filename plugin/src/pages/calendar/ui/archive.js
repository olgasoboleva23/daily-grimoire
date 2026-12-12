// Closing the window or date picker leaves the task in the archive.
import { t as tr } from "#/shared/i18n/index.js";
import { archiveTask, restoreTask, deferTaskAction } from "#/entities/task/index.js";
import { taskNotice } from "#/shared/ui/undoNotice.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import RestoreTaskWindow from "./RestoreTaskWindow/index.vue";

export async function archive(task) {
  taskNotice(tr("planning.calendar.archivedNotice"), task.name, await archiveTask(task));
}

export async function restore(task, pick, today) {
  const choice = await openWindow(RestoreTaskWindow, { task, today });

  if (!choice) return;

  function finish(date) {
    deferTaskAction(task.sourceKey, tr("planning.calendar.restoringNotice", { name: task.name }),
      () => restoreTask(task, date));
  }

  if (choice === "later") return finish(null);
  if (Array.isArray(choice)) return finish(choice);
  pick.startRestore({ text: task.name }, finish);
}
