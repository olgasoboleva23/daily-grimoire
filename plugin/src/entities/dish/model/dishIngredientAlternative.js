import { RecordModel } from "#/shared/lib/recordModel.js";
import { dish_ingredient_alternatives } from "#/shared/db/index.js";

export class DishIngredientAlternative extends RecordModel {
  static scope = "dishes";
  static table = dish_ingredient_alternatives;
}
