import { RecordModel } from "#/shared/lib/recordModel.js";
import { meal_plan_tasks } from "#/shared/db/index.js";

export class MealPlanTask extends RecordModel {
  static scope = "tasks";
  static table = meal_plan_tasks;
}
