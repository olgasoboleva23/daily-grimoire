// A completed reward purchase and the gold left after all purchases.
import { Record } from "#/shared/lib/record.js";

export class Purchase extends Record {
  get cost() { return this.record.price; }

  static balance(gold, purchases) {
    return [...purchases].reduce((balance, record) => balance - new Purchase(record).cost, gold);
  }
}
