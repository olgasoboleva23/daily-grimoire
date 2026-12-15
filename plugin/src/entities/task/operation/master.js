import { Task } from "../model/task.js";
import { TasksPluginLine } from "../model/tasksPluginLine.js";
import { editTaskLine } from "./changeTaskLine.js";

export const taskFromPool = (t, day, done) =>
  editTaskLine(t, line => TasksPluginLine.place(line, day, done));

export async function placeTask(t, day, done, today) {
  if (t.isPool) return taskFromPool(t, day, done);
  return editTaskLine(t, line => {
    const current = new Task(line);

    if (done && current.isOpen && current.isRecurring)
      return TasksPluginLine.backdateDone(TasksPluginLine.toggle(line, t.id, t.src.path), day, today);
    return TasksPluginLine.withMoveHistory(line, TasksPluginLine.place(line, day, done), today);
  });
}

export const setDue = (t, date) =>
  editTaskLine(t, line => TasksPluginLine.withMoveHistory(line, TasksPluginLine.setDue(line, date)));

export const toggleTaskLine = TasksPluginLine.toggle;
