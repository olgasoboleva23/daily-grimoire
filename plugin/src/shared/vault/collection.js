// @ts-check
// Access one JSON file of records by id. Writes use the current contents on disk.
// edit: the whole object through fn (null: nothing written); true when it was written.
// update: one record through fn (null: nothing written); false when the id isn't there.
// add: a record under a new id made inside the write from the file's keys.
import { editJson, readJson, serial } from "./files.js";
import { parse } from "../lib/check.js";
import { storedRecords } from "./files.yaml";
import { nextId } from "#/shared/lib/ids.js";

/** @template [T=any] */
export class Collection {
  #queue = serial();
  #path;

  /** @param {string} path */
  constructor(path) { this.#path = path; }

  get path() { return this.#path; }

  /** @param {unknown} json */
  recordsFrom(json) {
    return json === null ? null : parse(storedRecords, json);
  }

  /** @param {{ emptyAsMissing?: boolean }} [options] @returns {Promise<Record<string, T>>} */
  all = (options = {}) => readJson(this.path, {}, options);

  /** @param {(record: T, id: string) => boolean} [where] */
  entries = async where => {
    const entries = Object.entries(await this.all());

    return where ? entries.filter(([id, record]) => where(record, id)) : entries;
  };

  /** @param {string} id @returns {Promise<T | null>} */
  get = async id => {
    const all = await this.all();

    return Object.hasOwn(all, id) ? all[id] : null;
  };

  /** @param {(records: Record<string, T>) => Record<string, T> | null} fn */
  edit = fn => this.#queue(() => editJson(this.path, fn));

  /** @param {string} id @param {(record: T) => T | null} fn */
  update = (id, fn) => this.edit(all => {
    if (!Object.hasOwn(all, id) || !all[id]) return null;
    const record = fn(all[id]);

    return record === null ? null : { ...all, [id]: record };
  });

  /** @param {string} id @param {(record: T) => boolean} [matches] */
  remove = (id, matches = () => true) => this.edit(all => {
    if (!Object.hasOwn(all, id) || !matches(all[id])) return null;
    delete all[id];
    return all;
  });

  /** @param {T} record @param {string} prefix */
  add = async (record, prefix) => {
    let id = "";

    await this.edit(all => {
      id = nextId(prefix, Object.keys(all));
      return { ...all, [id]: record };
    });
    return id;
  };
}
