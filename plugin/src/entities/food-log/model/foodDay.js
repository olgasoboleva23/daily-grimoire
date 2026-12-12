// The meals and note recorded on a single journal date.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_days as days } from "#/shared/db/tables.js";

export class FoodDay extends RecordModel {
  static scope = "food";
  static table = days;

  static itemKey({ kind, id }) { return `${kind}:${id}`; }

  get eaten() { return this.record?.eaten ?? []; }
  get note() { return this.record?.note ?? ""; }
}
