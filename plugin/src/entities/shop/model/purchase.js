// A completed reward purchase and the gold left after all purchases.
import { DbModel } from "#/shared/db/dbModel.js";
import { reward_purchases } from "#/shared/db/tables.js";

export class Purchase extends DbModel {
  static scope = "purchases";
  static table = reward_purchases;

  get cost() { return this.record.price; }

  static balance(gold, purchases) {
    return [...purchases].reduce((balance, record) => balance - new Purchase(record).cost, gold);
  }
}
