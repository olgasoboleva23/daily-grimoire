// One list entry and the product it refers to in the catalog.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { shopping_list } from "#/shared/db/tables.js";
import { catOf } from "../lib/product.js";

export class MarketItem extends RecordModel {
  static scope = "shopping";
  static table = shopping_list;

  constructor(record, id, product = null) {
    super(record, id);
    this.product = product;
  }

  get item() { return this.record.item; }
  get name() { return this.product?.name ?? String(this.item); }
  get type() { return this.product?.type ?? "other"; }
  get category() { return catOf(this.type); }
  get doneOn() { return this.record.done; }
  get isOpen() { return this.doneOn === null; }
  get isDone() { return !!this.doneOn; }
  get needs() { return this.record.needs ?? []; }
}
