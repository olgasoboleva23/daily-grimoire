// Calendar-only date changes. Each returns its undo after the line change.
import { taskLine, editTaskLine } from "#/entities/task/index.js";

export const unplan = t => editTaskLine(t, line => taskLine.place(line, null, false));

export const pauseOrResume = (t, today) =>
  editTaskLine(t, line => taskLine.togglePause(line, today));
