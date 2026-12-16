// Open the task fields and native Tasks editor, then save against the snapshot taken before either.
import { t as tr } from "#/shared/i18n/index.js";
import { openTaskWindow } from "#/entities/task/index.js";
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { tasksApi } from "#/shared/host/index.js";
import { readTaskEdit } from "../scenario/readTaskEdit.js";
import { saveTaskEdit } from "../scenario/saveTaskEdit.js";

export async function editTask(t) {
  const task = t.task ?? t;
  const read = await readTaskEdit(t);
  const api = tasksApi();

  if (!read || (!t.isPool && !api)) return;
  const formValues = await openTaskWindow({
    taskId: task.id, preset: read.preset, variants: read.variants,
  });

  if (!formValues) return;
  const edited = t.isPool ? null : await api.editTaskLineModal(read.line);
  const undo = await saveTaskEdit(t, read, formValues, edited);
  undoNotice(tr("planning.tasks.edited"), formValues.name || task.name, undo);
}
