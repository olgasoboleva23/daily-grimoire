// The goal form edits its own fields and just the task links changed in that form.
import { addGoal, GoalWindow, saveGoal, useGoalStore } from "#/entities/goal/index.js";
import {
  changeGoalLinks, pickExistingTask, taskName, taskStore,
} from "#/entities/task/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";

import { serial } from "#/shared/vault/index.js";

const saveGoalWithLinks = serial();
const isReferenced = key => [...taskStore.records.values()].some(task => task.goal === key);

export function openGoal(goal) {
  const original = new Map([...taskStore.records].map(([id, task]) => [id, task.goal]));
  const linked = [...original].filter(([, key]) => goal && key === goal.key)
    .map(([id]) => id);
  const saveWithTasks = (input, selected) => saveGoalWithLinks(async () => {
    const key = goal?.key ?? input.key.trim();
    const save = () => goal ? saveGoal(key, input, goal.record) : addGoal(input);
    const changes = [
      ...selected.filter(id => !linked.includes(id))
        .map(id => ({ id, from: original.get(id), to: key })),
      ...linked.filter(id => !selected.includes(id)).map(id => ({ id, from: key, to: null })),
    ];

    if (!changes.length) return save();
    if (!await changeGoalLinks(changes)) return false;
    let saved;

    try {
      saved = await save();
      return saved;
    } finally {
      if (!saved) await changeGoalLinks(changes, true);
    }
  });

  function unavailable(id) {
    const key = taskStore.records.get(id)?.goal;

    if (!key || key === goal?.key) return "";
    const name = useGoalStore().goals?.[key]?.name ?? key;

    return `Уже в цели «${name}». Сначала отвяжите задачу там.`;
  }

  return openWindow(GoalWindow, {
    id: goal?.key, before: goal?.record, isReferenced, taskIds: linked, taskName, saveWithTasks,
    pickTask: selected => pickExistingTask(id => !selected.includes(id), unavailable),
  });
}
