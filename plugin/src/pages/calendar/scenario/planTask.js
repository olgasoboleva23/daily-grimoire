// Calendar-only date changes. Each returns its undo after the line change.
import { deleteTaskLine } from "#/features/edit-task/index.js";
import { TasksPluginLine, editTaskLine } from "#/entities/task/index.js";

export const unplan = deleteTaskLine;

export const pauseOrResume = (t, today) =>
  editTaskLine(t.src.plan ?? t, line => {
    if (t.isPaused) return TasksPluginLine.resume(line, today);
    if (t.date > today) return null;
    return TasksPluginLine.skipLines(TasksPluginLine.place(line, today, true));
  });
