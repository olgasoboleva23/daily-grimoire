// Read-only access to one stored record, its external ID and its plain JSON value.
import { markRaw } from "vue";

export class RecordModel {
  #record;
  #id;

  constructor(record, id) {
    markRaw(this);
    this.#record = record;
    this.#id = id;
  }

  get id() { return this.#id; }
  get record() { return this.#record; }
  toJSON() { return this.record; }
}
