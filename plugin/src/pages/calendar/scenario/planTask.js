// Calendar-only date changes. Each returns its undo after the line change.
import { deleteTaskLine } from "#/features/edit-task/index.js";
import { taskLine, editTaskLine } from "#/entities/task/index.js";

export const unplan = deleteTaskLine;

export const pauseOrResume = (t, today) =>
  editTaskLine(t.src.plan ?? t, line => {
    if (t.isPaused) return taskLine.resume(line, today);
    if (t.date > today) return null;
    return taskLine.skipLines(taskLine.place(line, today, true));
  });
