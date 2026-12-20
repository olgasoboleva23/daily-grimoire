import { RecordModel } from "#/shared/lib/recordModel.js";
import { meal_plans } from "#/shared/db/index.js";

export class MealPlan extends RecordModel {
  static table = meal_plans;
  static scope = "food";

  constructor(row, days) {
    super(row, row.id);
    this.days = days;
  }

  get from() { return this.days[0].date; }
  get to() { return this.days.at(-1).date; }
  get slotId() { return this.record.slot_id; }
  get item() {
    const { product_id, dish_id } = this.record;

    return dish_id ? { kind: "dish", id: dish_id } : { kind: "product", id: product_id };
  }
}
