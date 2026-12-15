// Calendar removal affects only the selected plan and its open children.
import { editTaskLine } from "#/entities/task/index.js";

export async function deleteTaskLine(task) {
  if (!task?.isOpen || !task.src.dbId) return false;
  return !!await editTaskLine(task, () => null);
}
