// Open the task fields and native Tasks editor, then save against the snapshot taken before either.
import { t as tr } from "#/shared/i18n/index.js";
import { Task, TasksPluginLine, openTaskWindow } from "#/entities/task/index.js";
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { tasksApi } from "#/shared/host/index.js";
import { readTaskEdit } from "../scenario/readTaskEdit.js";
import { saveTaskEdit } from "../scenario/saveTaskEdit.js";

export async function editTask(t) {
  const read = await readTaskEdit(t);
  const api = tasksApi();

  if (!read || (!t.isPool && !api)) return;
  const pick = await openTaskWindow({ taskId: t.id, preset: read.preset, variants: read.variants });

  if (!pick) return;
  let edited = null;

  if (!t.isPool) {
    const task = new Task(read.line, t.src, read.record ?? t.rec);

    edited = await api.editTaskLineModal(TasksPluginLine.withName(task.line, task.name));
  }

  const undo = await saveTaskEdit(t, read, pick, edited);
  undoNotice(tr("planning.tasks.edited"), pick.name || t.name, undo);
}
