// Shopping list entries and dated purchases, keyed by list entry ID.
import { and, eq, isNull, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { products, shopping_list as entries, shopping_needs as needs } from "#/shared/db/tables.js";

export function readShoppingRecords({ orm }) {
  const rows = orm.select({ entry: entries, dish: needs.dish, amount: needs.amount }).from(entries)
    .leftJoin(needs, eq(needs.list_id, entries.id)).orderBy(entries.id, needs.position).all();
  const records = {};

  for (const { entry: { id, product_id, purchased_on }, dish, amount } of rows) {
    const record = records[id] ??= { item: product_id, done: purchased_on };

    if (dish !== null) (record.needs ??= []).push({ dish, amount });
  }

  return records;
}

export function saveShoppingEntry({ orm }, id, record) {
  const fields = { product_id: record.item, purchased_on: record.done ?? null };

  orm.insert(entries).values({ id, ...fields })
    .onConflictDoUpdate({ target: entries.id, set: fields }).run();
  orm.delete(needs).where(eq(needs.list_id, id)).run();
  record.needs?.forEach(({ dish, amount }, position) =>
    orm.insert(needs).values({ list_id: id, position, dish, amount }).run());
}

class ShoppingList {
  addRequests = async requests => {
    const added = new Set(), joined = new Set();

    if (requests.length) await Collection.write("shopping", ({ orm }) => {
      const opened = new Map();

      for (const { item, dish, amount } of requests) {
        let id = opened.get(item);

        if (id === undefined) {
          const product = orm.select({ openEntry: entries.id }).from(products).leftJoin(entries,
            and(eq(entries.product_id, products.id), isNull(entries.purchased_on)))
            .where(and(eq(products.id, item), sql`${products.is_archived} IS NOT 1`))
            .orderBy(entries.id).limit(1).get();

          if (!product) {
            opened.set(item, null);
            continue;
          }

          id = product.openEntry;
          if (!id) {
            id = orm.insert(entries).values({ product_id: item }).returning({ id: entries.id })
              .get().id;
            added.add(id);
          }

          opened.set(item, id);
        }

        if (!id || !dish) continue;
        const position = orm.select({ next: sql`coalesce(max(${needs.position}) + 1, 0)` })
          .from(needs).where(eq(needs.list_id, id));
        const inserted = orm.insert(needs)
          .values({ list_id: id, position: sql`(${position})`, dish, amount })
          .onConflictDoNothing({ target: [needs.list_id, needs.dish, needs.amount] })
          .returning({ position: needs.position }).get();

        if (inserted && !added.has(id)) joined.add(id);
      }

      return added.size > 0 || joined.size > 0;
    });
    return { added: added.size, joined: joined.size };
  };

  // Buying and removing compare the visible row and its product after the latest sync.
  #openEntry(id, item) {
    return and(eq(entries.id, id), eq(entries.product_id, item), isNull(entries.purchased_on));
  }

  buy = (id, item, today) => Collection.write("shopping", ({ orm }) => {
    const where = this.#openEntry(id, item);

    if (!orm.select({ id: entries.id }).from(entries).where(where).get()) return false;
    orm.update(entries).set({ purchased_on: today() }).where(where).run();
    return true;
  });

  remove = (id, item) => Collection.write("shopping", ({ orm }) =>
    Boolean(orm.delete(entries).where(this.#openEntry(id, item))
      .returning({ id: entries.id }).get()));
}

export const list = new ShoppingList();
