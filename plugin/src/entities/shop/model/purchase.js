// A completed reward purchase and the gold left after all purchases.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class Purchase extends RecordModel {
  get cost() { return this.record.price; }

  static balance(gold, purchases) {
    return [...purchases].reduce((balance, record) => balance - new Purchase(record).cost, gold);
  }
}
