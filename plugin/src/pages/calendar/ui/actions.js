// Actions exposed by the calendar's task rows and drag zones.
import { reorderTasks } from "#/entities/task/index.js";
import { tickTask, skipTask, doneOnItsDay } from "#/features/complete-task/index.js";
import { archive, restore, removeForever } from "./archive.js";
import { placeOn, togglePause, unplanTask } from "./plan.js";

export function makeActions(ctx) {
  const { today, TASKS } = ctx;
  const reorderTargets = (day, task, time = task.dayGroup) =>
    ctx.model.reorderTargets(day, task, time, ctx.everything);

  return {
    canSkip: t => !!TASKS && t.canSkip,
    archive,
    restore, removeForever,
    tick: tickTask,
    skip: t => skipTask(t, today, TASKS),
    doneOnItsDay: t => doneOnItsDay(t, today, TASKS),
    unplan: t => unplanTask(t, today),
    pauseOrResume: (t, withUndo) => togglePause(t, today, withUndo),
    place: (t, day, done) => placeOn(t, day, done, today),
    reorderTargets,
    reorder: (t, to, after, day, time = to?.dayGroup ?? t.dayGroup) =>
      reorderTasks(reorderTargets(day, t, time), t, to, after, time),
  };
}
