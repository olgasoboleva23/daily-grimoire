// The goal form edits its own fields and just the task links changed in that form.
import { t } from "#/shared/i18n/index.js";
import { addGoal, GoalWindow, saveGoal, useGoalStore } from "#/entities/goal/index.js";
import {
  changeGoalLinks, pickExistingTask, taskName, useTaskStore,
} from "#/entities/task/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";

const taskStore = useTaskStore();

const isReferenced = key => [...taskStore.records.values()].some(task => task.goal === key);

export function openGoal(goal) {
  const original = new Map([...taskStore.records].map(([id, task]) => [id, task.goal]));
  const linked = [...original].filter(([, key]) => goal && key === goal.key)
    .map(([id]) => id);
  const saveWithTasks = (input, selected) => {
    const key = goal?.key ?? input.key.trim();
    const changes = [
      ...selected.filter(id => !linked.includes(id))
        .map(id => ({ id, from: original.get(id), to: key })),
      ...linked.filter(id => !selected.includes(id)).map(id => ({ id, from: key, to: null })),
    ];

    const linkTasks = changes.length ? () => changeGoalLinks(changes) : undefined;

    return goal ? saveGoal(goal.id, input, goal.record, linkTasks) : addGoal(input, linkTasks);
  };

  function unavailable(id) {
    const key = taskStore.records.get(id)?.goal;

    if (!key || key === goal?.key) return "";
    const name = useGoalStore().goals?.find(goal => goal.key === key)?.name ?? key;

    return t("widgets.goals.alreadyLinked", { name });
  }

  return openWindow(GoalWindow, {
    id: goal?.id, before: goal?.record, isReferenced, taskIds: linked, taskName, saveWithTasks,
    pickTask: selected => pickExistingTask(id => !selected.includes(id), unavailable),
  });
}
