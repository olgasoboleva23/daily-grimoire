import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_marks } from "#/shared/db/index.js";

export class FoodMark extends RecordModel {
  static scope = "food-settings";
  static table = food_marks;
}
