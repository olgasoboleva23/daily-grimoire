import { Task } from "../model/task.js";
import * as taskLine from "../model/taskLine.js";
import { editTaskLine } from "./changeTaskLine.js";

export const taskFromPool = (t, day, done) =>
  editTaskLine(t, line => taskLine.place(line, day, done));

export async function placeTask(t, day, done, today) {
  if (t.isPool) return taskFromPool(t, day, done);
  return editTaskLine(t, line => {
    const current = new Task(line);

    if (done && current.isOpen && current.isRecurring)
      return taskLine.backdateDone(taskLine.toggle(line, t.id, t.src.path), day, today);
    return taskLine.withMoveHistory(line, taskLine.place(line, day, done), today);
  });
}

export const setDue = (t, date) =>
  editTaskLine(t, line => taskLine.withMoveHistory(line, taskLine.setDue(line, date)));

export const toggleTaskLine = taskLine.toggle;
