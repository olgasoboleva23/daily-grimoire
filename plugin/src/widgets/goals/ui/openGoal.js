// The goal form edits its own fields and just the task links changed in that form.
import { t } from "#/shared/i18n/index.js";
import { addGoal, GoalWindow, saveGoal, useGoalStore } from "#/entities/goal/index.js";
import {
  pickExistingTask, taskName, useTaskStore,
} from "#/entities/task/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";

const taskStore = useTaskStore();

export function openGoal(goal) {
  const saveWithTask = (input, taskId) => goal
    ? saveGoal(goal.id, input, goal.record, taskId)
    : addGoal(input, taskId ?? undefined);

  function unavailable(id) {
    const key = taskStore.records.get(id)?.goal;

    if (!key || key === goal?.key) return "";
    const name = useGoalStore().goals?.find(goal => goal.key === key)?.name ?? key;

    return t("widgets.goals.alreadyLinked", { name });
  }

  return openWindow(GoalWindow, {
    id: goal?.id, before: goal?.record, taskName, saveWithTask,
    pickTask: selected => pickExistingTask(id => !selected.includes(id), unavailable),
  });
}
