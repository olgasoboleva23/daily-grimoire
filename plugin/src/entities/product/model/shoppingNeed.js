import { RecordModel } from "#/shared/lib/recordModel.js";
import { shopping_needs } from "#/shared/db/index.js";

export class ShoppingNeed extends RecordModel {
  static scope = "shopping";
  static table = shopping_needs;
}
