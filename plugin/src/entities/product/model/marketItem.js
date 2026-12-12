// One list entry and the product it refers to in the catalog.
import { DbModel } from "#/shared/db/dbModel.js";
import { eq } from "drizzle-orm";
import { shopping_list as entries, shopping_needs as needs } from "#/shared/db/tables.js";
import { catOf } from "../lib/product.js";

export class MarketItem extends DbModel {
  static scope = "shopping";
  static table = entries;

  static readAll(orm) {
    const rows = orm.select({ entry: entries, dish: needs.dish, amount: needs.amount })
      .from(entries)
      .leftJoin(needs, eq(needs.list_id, entries.id)).orderBy(entries.id, needs.position).all();
    const records = {};

    for (const { entry: { id, product_id, purchased_on }, dish, amount } of rows) {
      const record = records[id] ??= { item: product_id, done: purchased_on };

      if (dish !== null) (record.needs ??= []).push({ dish, amount });
    }

    return records;
  }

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
