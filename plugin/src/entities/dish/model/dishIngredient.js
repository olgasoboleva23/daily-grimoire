import { RecordModel } from "#/shared/lib/recordModel.js";
import { dish_ingredients } from "#/shared/db/index.js";

export class DishIngredient extends RecordModel {
  static scope = "dishes";
  static table = dish_ingredients;
}
