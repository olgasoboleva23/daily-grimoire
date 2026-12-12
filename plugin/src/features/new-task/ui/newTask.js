// Pick or enter a task, ask for any missing fields, then open the native Tasks dialog.
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { addTaskToStage } from "#/entities/project/index.js";
import { say } from "#/shared/ui/notice.js";
import { taskContract, taskLine, openTaskWindow, pickTask } from "#/entities/task/index.js";
import { tasksApi } from "#/shared/host/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { saveNewTask } from "../scenario/saveNewTask.js";

export async function newTask(stage, day = null) {
  const found = await pickTask();

  if (!found) return null;
  const ready = !found.isNew && taskContract.hasRequiredFields(found.picks);
  const pick = ready ? found.picks : await openTaskWindow({
    taskId: found.id, preset: found.picks, isNew: true,
  });

  if (!pick) return null;
  const api = tasksApi();

  if (!api) {
    say("Tasks plugin is off — task not saved");
    return null;
  }

  const today = todayYmd();
  const initial = taskLine.setDue(taskLine.create(found.name, today), day);
  const edited = await api.editTaskLineModal(
    day && day < today ? taskLine.place(initial, day, true) : initial,
  );

  if (!edited) return null;
  let undo, setLink;
  const id = await saveNewTask(found.name, pick, edited, found.id, revert => { undo = revert; });

  if (!id) return null;
  if (stage) await addTaskToStage(stage.project, stage.index, stage, id,
    change => { setLink = change; });
  undoNotice("Создано ·", taskLine.fromEditor(edited, id).name || found.name, async () => {
    if (!setLink) return undo();
    if (!await setLink(false)) return say("Project changed — undo not applied");
    let restored = false;

    try {
      restored = await undo();
      return restored;
    } finally {
      if (!restored) await setLink(true);
    }
  });
  return id;
}
