// Shopping list entries and dated purchases, keyed by list entry ID.
import { Collection } from "#/shared/db/collection.js";

export function readShoppingRecords({ select }) {
  const rows = select("shopping_list", { orderBy: ["rowid"] });
  const records = Object.fromEntries(rows.map(row => [row.id, {
    item: row.product_id, done: row.purchased_on,
  }]));

  if (rows.length) {
    const needs = select("shopping_needs", { orderBy: ["list_id", "position"] });

    for (const { list_id, dish, amount } of needs)
      (records[list_id].needs ??= []).push({ dish, amount });
  }

  return records;
}

export function saveShoppingEntry({ upsert, insert, deleteWhere }, id, record) {
  const { item, done, needs } = record;

  upsert("shopping_list", { id, product_id: item, purchased_on: done }, ["id"]);
  deleteWhere("shopping_needs", { list_id: id });
  needs?.forEach(({ dish, amount }, position) =>
    insert("shopping_needs", { list_id: id, position, dish, amount }));
}

class ShoppingList {
  addRequests = async requests => {
    const added = new Set(), joined = new Set();

    if (requests.length) await Collection.write("shopping", ({ select, insert, appendUnique,
      lastInsertedId }) => {
      const opened = new Map();

      for (const { item, dish, amount } of requests) {
        let id = opened.get(item);

        if (id === undefined) {
          const [product] = select("products", {
            columns: ["id"], where: { id: item }, whereNot: { is_archived: 1 },
          });

          if (!product) {
            opened.set(item, null);
            continue;
          }

          const [row] = select("shopping_list", {
            columns: ["id"], where: { product_id: item, purchased_on: null },
            orderBy: ["rowid"], limit: 1,
          });
          id = row?.id;

          if (!id) {
            insert("shopping_list", { product_id: item });
            id = lastInsertedId();
            added.add(id);
          }

          opened.set(item, id);
        }

        if (!id || !dish) continue;
        const inserted = appendUnique("shopping_needs", { list_id: id }, { dish, amount });

        if (inserted && !added.has(id)) joined.add(id);
      }

      return added.size > 0 || joined.size > 0;
    });
    return { added: added.size, joined: joined.size };
  };

  // Buying and removing compare the visible row and its product after the latest sync.
  #editOpen(id, item, edit) {
    return Collection.write("shopping", rows => {
      const [row] = rows.select("shopping_list", {
        where: { id, product_id: item, purchased_on: null }, limit: 1,
      });

      return row ? Boolean(edit(rows)) : false;
    });
  }

  buy = (id, item, today) =>
    this.#editOpen(id, item, ({ update }) =>
      update("shopping_list", { purchased_on: today() }, { id }));

  remove = (id, item) =>
    this.#editOpen(id, item, ({ deleteWhere }) => deleteWhere("shopping_list", { id }));
}

export const list = new ShoppingList();
