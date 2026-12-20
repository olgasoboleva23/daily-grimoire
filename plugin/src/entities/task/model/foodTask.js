import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_tasks } from "#/shared/db/index.js";

export class FoodTask extends RecordModel {
  static table = food_tasks;
  static scope = "tasks";
}
