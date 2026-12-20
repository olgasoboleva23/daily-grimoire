import { RecordModel } from "#/shared/lib/recordModel.js";
import { meal_plan_days } from "#/shared/db/index.js";

export class MealPlanDay extends RecordModel {
  static table = meal_plan_days;
  static scope = "food";

  constructor(row) { super(row, row.id); }

  get date() { return this.record.date; }
  get status() {
    return this.record.meal_id ? "eaten" : this.record.is_skipped ? "skipped" : "planned";
  }
}
