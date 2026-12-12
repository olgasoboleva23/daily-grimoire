// Validate catalog edits, allocate product IDs and update open shopping entries.
import { and, eq, isNull, sql } from "drizzle-orm";
import { nextPosition } from "#/shared/db/query.js";
import { products, shopping_list as entries, shopping_needs as needs } from "#/shared/db/tables.js";
import { Notice } from "obsidian";
import { serial } from "#/shared/vault/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/product.js";
import { Product } from "../model/product.js";
import { MarketItem } from "../model/marketItem.js";

const changed = "The item changed meanwhile, nothing written";

export const adding = serial();

class ProductOperations extends RecordOperations {
  addProduct = async ({ name, marks = [] }) => {
    const result = contract.product({ name, type: "food", marks });

    return this.apply(result, value => adding(() => Product.add(contract.catalogRecord(value))),
      null);
  };

  editProduct = async (id, values, before) => {
    let problem;
    const saved = await Product.update(id, current => {
      if (current.deleted || !RecordOperations.matches(current, before)) return null;
      const result = contract.product(values);

      if (result.valid) return contract.catalogRecord(result.value, current);
      problem = result.problem;
      return null;
    });

    if (problem) return this.say(problem);
    if (!saved) new Notice("Item changed. Open it again to edit.");
    return saved;
  };

  resolveProduct = async (name, type, id) => {
    if (!id) return this.apply(contract.product({ name, type }),
      value => Product.add(contract.catalogRecord(value), true));

    if (!await Product.find(id)) throw new Error(`Market record ${id} is missing`);
    return id;
  };

  writeShoppingList = async input => {
    const checked = contract.requests(input);

    if (!checked.valid) {
      this.say(checked.problem);
      return { added: 0, joined: 0 };
    }

    const requests = checked.value;
    const added = new Set(), joined = new Set();

    if (requests.length) await MarketItem.transaction(orm => {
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
        const position = nextPosition(orm, needs, eq(needs.list_id, id));
        const inserted = orm.insert(needs)
          .values({ list_id: id, position, dish, amount })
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

  buyItem = async ({ listId, id }) => {
    return await MarketItem.transaction(orm => {
      const where = this.#openEntry(listId, id);

      if (!orm.select({ id: entries.id }).from(entries).where(where).get()) return false;
      orm.update(entries).set({ purchased_on: todayYmd() }).where(where).run();
      return true;
    }) || this.say(changed);
  };

  removeItem = async ({ listId, id }) =>
    await MarketItem.transaction(orm => Boolean(orm.delete(entries)
      .where(this.#openEntry(listId, id)).returning({ id: entries.id }).get()))
      || this.say(changed);
}

export const {
  addProduct, editProduct, buyItem, removeItem, resolveProduct, writeShoppingList,
} = new ProductOperations(Product);
