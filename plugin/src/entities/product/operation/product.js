// Validate catalog edits, allocate product IDs and update open shopping entries.
import { Notice } from "obsidian";
import { serial } from "#/shared/vault/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import { ok, fail } from "#/shared/lib/check.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/product.js";
import { catalog, readMarketItem } from "../model/repository/items.js";
import { list, readList } from "../model/repository/list.js";

const changed = "The item changed meanwhile, nothing written";
const open = (record, item) => record?.done === null && record.item === item;

export const adding = serial();

async function addCatalogItem(record, reuseName = false) {
  const listed = Object.values(await readList());
  let id;
  await catalog.edit(records => {
    if (reuseName) {
      const name = record.name.trim().toLowerCase();
      id = Object.keys(records).find(k => !records[k].deleted
        && records[k].name.trim().toLowerCase() === name);
      if (id) return null;
    }

    id = nextId("m", [...Object.keys(records), ...listed.map(i => i.item)]);
    records[id] = record;
    return records;
  });
  return id;
}

class ProductOperations extends RecordOperations {
  missingRecordMessage = changed;

  addProduct = async ({ name, marks = [] }) => {
    const result = contract.product({ name, type: "food", marks });

    if (!result.valid) {
      say(result.problem);
      return null;
    }

    return adding(() => addCatalogItem(contract.catalogRecord(result.value)));
  };

  editProduct = async (id, values, before) => {
    let problem;
    const saved = await catalog.update(id, current => {
      if (current.deleted || JSON.stringify(current) !== JSON.stringify(before)) return null;
      const result = contract.product(values);

      if (result.valid) return contract.catalogRecord(result.value, current);
      problem = result.problem;
      return null;
    });

    if (problem) return say(problem);
    if (!saved) new Notice("Item changed. Open it again to edit.");
    return saved;
  };

  resolveProduct = async (name, type, id) => {
    if (!id) {
      const result = contract.product({ name, type });

      if (!result.valid) return say(result.problem);
      return addCatalogItem(contract.catalogRecord(result.value), true);
    }

    if (!await readMarketItem(id)) throw new Error(`Market record ${id} is missing`);
    return id;
  };

  buyItem = ({ listId, id }) => this.change(listId,
    record => open(record, id) ? ok(todayYmd()) : fail(changed),
    (record, done) => ({ ...record, done }));

  removeItem = ({ listId, id }) => this.remove(listId,
    record => open(record, id) ? ok(record) : fail(changed));

  writeShoppingList = async requests => {
    const result = contract.requests(requests);

    if (!result.valid) {
      say(result.problem);
      return { added: 0, joined: 0 };
    }

    const added = new Set(), joined = new Set();

    if (requests.length) await this.repository.edit(all => {
      const existing = new Map();
      const next = { ...all };

      for (const [id, row] of Object.entries(all)) {
        if (row.done === null && !existing.has(row.item)) existing.set(row.item, id);
      }

      for (const { item, dish, amount } of result.value) {
        let id = existing.get(item);

        if (!id) {
          id = nextId("l", Object.keys(next));
          next[id] = { item, done: null };
          existing.set(item, id);
          added.add(id);
        }

        const row = next[id], needs = row.needs ?? [];

        if (!dish || needs.some(n => n.dish === dish && n.amount === amount)) continue;
        next[id] = { ...row, needs: [...needs, { dish, amount }] };
        if (!added.has(id)) joined.add(id);
      }

      return added.size || joined.size ? next : null;
    });
    return { added: added.size, joined: joined.size };
  };
}

export const {
  addProduct, editProduct, buyItem, removeItem, resolveProduct, writeShoppingList,
} = new ProductOperations(list);
