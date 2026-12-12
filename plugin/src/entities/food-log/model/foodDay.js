// The meals and note recorded on a single journal date.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class FoodDay extends RecordModel {
  static itemKey({ kind, id }) { return `${kind}:${id}`; }

  get eaten() { return this.record?.eaten ?? []; }
  get note() { return this.record?.note ?? ""; }
}
