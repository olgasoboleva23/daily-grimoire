// Report confirmed date and recurrence changes.
import { placeTask } from "#/entities/task/index.js";
import { dm } from "#/shared/lib/dates.js";
import { taskNotice, undoNotice } from "#/shared/ui/undoNotice.js";
import { pauseOrResume, unplan } from "../scenario/planTask.js";

export async function unplanTask(t) {
  taskNotice("↩ no date", t.text, await unplan(t));
}

export async function togglePause(t, today, withUndo) {
  const mark = t.isPaused ? "▶" : "⏸";
  const saved = await pauseOrResume(t, today);

  if (withUndo) undoNotice(mark, t.text, saved);
  else taskNotice(mark, t.text, saved);
}

export async function placeOn(t, day, done, today, api) {
  const saved = await placeTask(t, day, done, today, api);
  const mark = !day ? "↩ no date" : `${done ? "✓" : "↪"} ${dm(day)}`;

  if (typeof saved === "function") undoNotice(mark, t.text, saved);
  else taskNotice(mark, t.text, saved);
  return saved;
}
