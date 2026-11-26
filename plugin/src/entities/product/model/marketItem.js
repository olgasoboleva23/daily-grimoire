// One list entry and the product it refers to in the catalog.
import { Record } from "#/shared/lib/record.js";
import { catOf } from "../lib/product.js";

export class MarketItem extends Record {
  constructor(record, id, product = null) {
    super(record, id);
    this.product = product;
  }

  get item() { return this.record.item; }
  get name() { return this.product?.name ?? this.item; }
  get type() { return this.product?.type ?? "other"; }
  get category() { return catOf(this.type); }
  get doneOn() { return this.record.done; }
  get isOpen() { return this.doneOn === null; }
  get isDone() { return !!this.doneOn; }
  get needs() { return this.record.needs ?? []; }
}
