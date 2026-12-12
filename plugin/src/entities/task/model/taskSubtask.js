import { RecordModel } from "#/shared/lib/recordModel.js";
import { task_subtasks } from "#/shared/db/index.js";

export class TaskSubtask extends RecordModel {
  static scope = "tasks";
  static table = task_subtasks;
}
