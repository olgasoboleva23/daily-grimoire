import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_meals } from "#/shared/db/index.js";

export class FoodMeal extends RecordModel {
  static scope = "food";
  static table = food_meals;
}
