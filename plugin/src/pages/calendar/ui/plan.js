// Show the calendar's date and recurrence changes with their Undo button.
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { pauseOrResume, unplan } from "../scenario/planTask.js";

export async function unplanTask(t) {
  const undo = await unplan(t);
  undoNotice("↩ no date", t.text, undo);
}

export async function togglePause(t, today) {
  const mark = t.isPaused ? "▶" : "⏸";
  const undo = await pauseOrResume(t, today);
  undoNotice(mark, t.text, undo);
}
