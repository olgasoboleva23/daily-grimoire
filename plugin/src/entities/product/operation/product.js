// Add recipe requests to the shopping list, buy or remove a displayed open entry.
import { todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import { ok, fail } from "#/shared/lib/check.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/product.js";
import { addCatalogItem, readMarketItem } from "../model/repository/items.js";
import { list } from "../model/repository/list.js";

const changed = "The item changed meanwhile, nothing written";
const open = (record, item) => record?.done === null && record.item === item;

class ProductOperations extends RecordOperations {
  missingRecordMessage = changed;

  resolveProduct = async (name, type, id) => {
    if (!id) return addCatalogItem({ name, type }, true);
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
  buyItem, removeItem, resolveProduct, writeShoppingList,
} = new ProductOperations(list);
