// Let Tasks produce the next recurring copy and return the guarded undo for the changed lines.
import { TasksPluginLine, editTaskLine, toggleTaskLine } from "#/entities/task/index.js";

export const tickTask = t =>
  editTaskLine(t, line => toggleTaskLine(line, t.id, t.src.path));

// Skipping an overdue copy schedules its next occurrence from today.
export const skip = (t, today, api) => editTaskLine(t, line => TasksPluginLine.skipLines(
  toggleTaskLine(line, t.id, t.src.path, api), t.isOverdue(today) ? today : null), { skip: true });

export const doneOnItsDay = (t, today, api) => editTaskLine(t,
  line => TasksPluginLine.backdateDone(toggleTaskLine(line, t.id, t.src.path, api), t.date, today));
