// Pick or enter a task, ask for any missing fields, then open the native Tasks dialog.
import { t as tr } from "#/shared/i18n/index.js";
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { addTaskToStage, useProjectStore } from "#/entities/project/index.js";
import { say } from "#/shared/ui/notice.js";
import {
  useTaskStore, TaskContract, TasksPluginLine, openTaskWindow, pickTask,
} from "#/entities/task/index.js";
import { tasksApi } from "#/shared/host/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { saveNewTask } from "../scenario/saveNewTask.js";

export async function newTask(stage, day = null) {
  let project = null;

  if (stage) {
    const { projects } = useProjectStore();
    const current = projects?.get(stage.project);

    if (current) {
      const taskProjects = new Map();

      for (const { name, stages } of projects.values()) {
        const tasks = new Set(stages.flatMap(stage => stage.tasks));

        for (const id of tasks) {
          if (!taskProjects.has(id)) taskProjects.set(id, []);
          taskProjects.get(id).push(name);
        }
      }

      project = { name: current.name, taskProjects };
    }
  }

  const found = await pickTask(project);

  if (!found) return null;
  const ready = !found.isNew && TaskContract.hasRequiredFields(found.picks);
  const formValues = ready ? found.picks : await openTaskWindow({
    taskId: found.id, preset: found.picks, isNew: true,
  });

  if (!formValues) return null;
  const api = tasksApi();

  if (!api) {
    say(tr("planning.tasks.tasksDisabled"));
    return null;
  }

  const today = todayYmd();
  const rule = useTaskStore().records.get(found.id)?.recurrence_rule;
  const initial = TasksPluginLine.setDue(TasksPluginLine.format(found.name, {}, rule), day);
  const edited = await api.editTaskLineModal(
    day && day < today ? TasksPluginLine.place(initial, day, true) : initial,
  );

  if (!edited) return null;
  let undo, setLink;
  const id = await saveNewTask(found.name, formValues, edited, found.id,
    revert => { undo = revert; }, { inProject: !!stage });

  if (!id) return null;
  if (stage) await addTaskToStage(stage.project, stage, id,
    change => { setLink = change; });
  const name = TasksPluginLine.parse(edited)[0]?.words || found.name;

  undoNotice(tr("planning.tasks.created"), name, async () => {
    if (!setLink) return undo();
    if (!await setLink(false)) return say(tr("planning.tasks.cannotUndo"));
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
