// Show the task and its Undo button after a successful completion or skip.
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { tickTask, skip, doneOnItsDay } from "../scenario/completeTask.js";

export async function tick(t) {
  const undo = await tickTask(t);
  undoNotice("✓", t.text, undo);
}

export async function skipTask(t, today, api) {
  const undo = await skip(t, today, api);
  undoNotice("⏭", t.text, undo);
}

export async function completeOnItsDay(t, today, api) {
  const undo = await doneOnItsDay(t, today, api);
  undoNotice("✓", t.text, undo);
}
