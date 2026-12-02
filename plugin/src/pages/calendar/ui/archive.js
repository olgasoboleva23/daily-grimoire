// Closing the window or date picker leaves the task in the archive.
import { archiveTask, restoreTask } from "#/entities/task/index.js";
import { taskNotice } from "#/shared/ui/undoNotice.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import RestoreTaskWindow from "./RestoreTaskWindow/index.vue";

export async function archive(task) {
  taskNotice("В архиве ·", task.name, await archiveTask(task));
}

export async function restore(task, pick, today) {
  const choice = await openWindow(RestoreTaskWindow, { task, today });

  if (!choice) return;

  async function finish(date) {
    const saved = await restoreTask(task, date);
    taskNotice("Возвращено из архива ·", task.name, saved);
    return saved;
  }

  if (choice === "later") return finish(null);
  if (Array.isArray(choice)) return finish(choice);
  pick.startRestore({ text: task.name }, finish);
}
