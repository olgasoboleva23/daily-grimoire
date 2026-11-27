// The meals and note recorded on a single journal date.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class FoodDay extends RecordModel {
  get eaten() { return this.record?.eaten ?? []; }
  get note() { return this.record?.note ?? ""; }
}
