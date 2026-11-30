// Report confirmed date and recurrence changes.
import { taskNotice } from "#/shared/ui/undoNotice.js";
import { pauseOrResume, unplan } from "../scenario/planTask.js";

export async function unplanTask(t) {
  taskNotice("↩ no date", t.text, await unplan(t));
}

export async function togglePause(t, today) {
  const mark = t.isPaused ? "▶" : "⏸";
  taskNotice(mark, t.text, await pauseOrResume(t, today));
}
