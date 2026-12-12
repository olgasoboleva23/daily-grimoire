import { markRaw } from "vue";

export class Model {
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
