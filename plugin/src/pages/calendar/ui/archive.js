import { t as tr } from "#/shared/i18n/index.js";
import {
  archiveChoices, archiveTask, restoreTask, deleteArchived, deferTaskAction,
} from "#/entities/task/index.js";
import { taskNotice } from "#/shared/ui/undoNotice.js";
import { confirm, openWindow } from "#/shared/ui/Window/index.ts";
import RestoreTaskWindow from "./RestoreTaskWindow/index.vue";
import ArchiveTaskWindow from "./ArchiveTaskWindow.vue";

export async function archive(target) {
  const task = target.task ?? target;
  const choices = task.record.subtasks?.length && await archiveChoices(task);
  const children = choices?.eligible.length
    ? await openWindow(ArchiveTaskWindow, { name: task.name, ...choices }) : [];

  if (!children) return;
  taskNotice(tr("planning.calendar.archivedNotice"), task.name, await archiveTask(task, children));
}

export async function removeForever(task) {
  const label = tr("planning.calendar.deleteForever");

  if (await confirm(tr("planning.calendar.confirmForever", { name: task.name }),
    [{ name: tr("planning.calendar.task"), text: tr("planning.calendar.deleteHistory") }], label))
    taskNotice(label, task.name, await deleteArchived(task));
}

export async function restore(task, pick) {
  const choice = await openWindow(RestoreTaskWindow, { task });

  if (!choice) return;

  function finish(date) {
    deferTaskAction(task.sourceKey, tr("planning.calendar.restoringNotice", { name: task.name }),
      () => restoreTask(task, date));
  }

  if (choice === "later") return finish(null);
  pick.startRestore({ text: task.name }, finish);
}
