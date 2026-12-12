// Report confirmed date and recurrence changes.
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../lib/calendarDate.js";
import { placeTask } from "#/entities/task/index.js";
import { taskNotice, undoNotice } from "#/shared/ui/undoNotice.js";
import { pauseOrResume, unplan } from "../scenario/planTask.js";

export async function unplanTask(t) {
  taskNotice(tr("planning.calendar.undatedNotice"), t.text, await unplan(t));
}

export async function togglePause(t, today, withUndo) {
  const mark = t.isPaused ? "▶" : "⏸";
  const saved = await pauseOrResume(t, today);

  if (withUndo) undoNotice(mark, t.text, saved);
  else taskNotice(mark, t.text, saved);
}

export async function placeOn(t, day, done, today) {
  const saved = await placeTask(t, day, done, today);
  const mark = !day ? tr("planning.calendar.undatedNotice")
    : `${done ? "✓" : "↪"} ${calendarDate(day, { day: "numeric", month: "short" })}`;

  if (typeof saved === "function") undoNotice(mark, t.text, saved);
  else taskNotice(mark, t.text, saved);
  return saved;
}
