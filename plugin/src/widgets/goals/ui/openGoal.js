// Open a goal for creation or editing, checking linked tasks when deletion is requested.
import { GoalWindow } from "#/entities/goal/index.js";
import { taskStore } from "#/entities/task/index.js";
import { openWindow } from "#/shared/ui/Window/index.ts";

const isReferenced = key => [...taskStore.records.values()].some(task => task.goal === key);

export const openGoal = goal => openWindow(GoalWindow, {
  id: goal?.key, before: goal?.record, isReferenced,
});
