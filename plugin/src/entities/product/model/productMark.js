import { RecordModel } from "#/shared/lib/recordModel.js";
import { product_marks } from "#/shared/db/index.js";

export class ProductMark extends RecordModel {
  static scope = "products";
  static table = product_marks;
}
