// The meals and note recorded on a single journal date.
import { Record } from "#/shared/lib/record.js";

export class FoodDay extends Record {
  get eaten() { return this.record?.eaten ?? []; }
  get note() { return this.record?.note ?? ""; }
}
