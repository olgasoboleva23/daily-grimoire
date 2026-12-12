import { RecordModel } from "#/shared/lib/recordModel.js";
import { task_steps } from "#/shared/db/index.js";

export class TaskStep extends RecordModel {
  static scope = "tasks";
  static table = task_steps;
}
