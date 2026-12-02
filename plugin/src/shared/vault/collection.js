// Access one JSON file of records by id. Writes use the current contents on disk.
// edit: the whole object through fn (null: nothing written); true when it was written.
// update: one record through fn (null: nothing written); false when the id isn't there.
// add: a record under a new id made inside the write from the file's keys.
import { editJson, readJson, serial } from "./files.js";
import { parse } from "../lib/check.js";
import { storedRecords } from "./files.yaml";
import { nextId } from "#/shared/lib/ids.js";

export class Collection {
  #queue = serial();
  #path;

  constructor(path) { this.#path = path; }

  get path() { return this.#path; }

  recordsFrom(json) {
    return json === null ? null : parse(storedRecords, json);
  }

  all = () => readJson(this.path, {});

  get = async id => {
    const all = await this.all();

    return Object.hasOwn(all, id) ? all[id] : null;
  };

  edit = fn => this.#queue(() => editJson(this.path, fn));

  update = (id, fn) => this.edit(all => {
    if (!Object.hasOwn(all, id) || !all[id]) return null;
    const record = fn(all[id]);

    return record === null ? null : { ...all, [id]: record };
  });

  add = async (record, prefix) => {
    let id = "";

    await this.edit(all => {
      id = nextId(prefix, Object.keys(all));
      return { ...all, [id]: record };
    });
    return id;
  };
}
