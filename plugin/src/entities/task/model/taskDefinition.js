import { RecordModel } from "#/shared/lib/recordModel.js";
import { tasks } from "#/shared/db/tables.js";

export class TaskDefinition extends RecordModel {
  static scope = "tasks";
  static table = tasks;
}
