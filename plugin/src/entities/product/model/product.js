// A catalog product and its fields as shown in the food journal and ingredient picker.
import { Record } from "#/shared/lib/record.js";

export class Product extends Record {
  get name() { return this.record.name; }
  get isFood() { return this.record.type === "food"; }
  get marks() { return this.record.marks ?? []; }
  get deleted() { return this.record.deleted; }
}
