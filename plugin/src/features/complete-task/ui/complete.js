// Report completions and skips. Completions can be undone from the notice.
import { deferTaskAction } from "#/entities/task/index.js";
import { taskNotice, undoNotice } from "#/shared/ui/undoNotice.js";
import { tickTask, skip, doneOnItsDay } from "../scenario/completeTask.js";

export async function tick(t) {
  const undo = await tickTask(t);
  undoNotice("✓", t.text, undo);
}

export async function skipTask(t, today, api) {
  taskNotice("⏭", t.text, await skip(t, today, api));
}

export async function completeOnItsDay(t, today, api) {
  const undo = await doneOnItsDay(t, today, api);
  undoNotice("✓", t.text, undo);
}


export function deferTick(task) {
  const label = task.isDone ? "Снять выполнение" : "Выполнение";

  deferTaskAction(task.sourceKey, `${task.text} · ${label}`, () => tickTask(task));
}
