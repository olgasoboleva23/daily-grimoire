// A catalog product and its fields as shown in the food journal and ingredient picker.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { sql } from "drizzle-orm";
import { products } from "#/shared/db/tables.js";

export class Product extends RecordModel {
  static scope = "products";
  static table = products;
  static available = sql`${products.is_archived} IS NOT 1`;

  static find(id) {
    return this.read(() => {
      const row = super.find(id);

      return row && !row.is_archived ? row : null;
    });
  }

  get name() { return this.record.name; }
  get isFood() { return this.record.type === "food"; }
  get marks() { return this.record.marks ?? []; }
  get deleted() { return this.record.deleted; }
}
