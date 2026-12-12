// Read shopping entries with their recipe needs and maintain the open list.
import { ShoppingNeed } from "../model/shoppingNeed.js";
import { and, eq, isNull } from "drizzle-orm";
import {
  nextPosition, products, shopping_list as entries, shopping_needs as needs,
} from "#/shared/db/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/product.js";
import { Product } from "../model/product.js";
import { MarketItem } from "../model/marketItem.js";

const changed = "The item changed meanwhile, nothing written";

export class MarketItemOperations extends RecordOperations {
  static index() {
    return MarketItem.read(() => {
      const rows = MarketItem.select({ entry: entries, dish: needs.dish, amount: needs.amount })
        .from(entries)
        .leftJoin(needs, eq(needs.list_id, entries.id)).orderBy(entries.id, needs.position).all();
      const records = {};

      for (const { entry: { id, product_id, purchased_on }, dish, amount } of rows) {
        const record = records[id] ??= { item: product_id, done: purchased_on };

        if (dish !== null) (record.needs ??= []).push({ dish, amount });
      }

      return records;
    });
  }

  writeShoppingList = async input => {
    const checked = contract.requests(input);

    if (!checked.valid) {
      this.say(checked.problem);
      return { added: 0, joined: 0 };
    }

    const requests = checked.value;
    const added = new Set(), joined = new Set();

    if (requests.length) await MarketItem.transaction(() => {
      const opened = new Map();

      for (const { item, dish, amount } of requests) {
        let id = opened.get(item);

        if (id === undefined) {
          const product = Product.select({ openEntry: entries.id })
            .from(products).leftJoin(entries,
            and(eq(entries.product_id, products.id), isNull(entries.purchased_on)))
            .where(and(eq(products.id, item), Product.available))
            .orderBy(entries.id).limit(1).get();

          if (!product) {
            opened.set(item, null);
            continue;
          }

          id = product.openEntry;
          if (!id) {
            id = MarketItem.insert(entries).values({ product_id: item })
              .returning({ id: entries.id })
              .get().id;
            added.add(id);
          }

          opened.set(item, id);
        }

        if (!id || !dish) continue;
        const position = nextPosition(ShoppingNeed, eq(needs.list_id, id));
        const inserted = ShoppingNeed.insert(needs)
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
  #openEntry(item) {
    return and(eq(entries.product_id, item), isNull(entries.purchased_on));
  }

  buyItem = async ({ listId, id }) =>
    await MarketItem.update(listId, { purchased_on: todayYmd() }, this.#openEntry(id))
      || this.say(changed);

  removeItem = async ({ listId, id }) =>
    await MarketItem.transaction(() => Boolean(MarketItem.delete(entries)
      .where(and(eq(entries.id, listId), this.#openEntry(id))).returning({ id: entries.id }).get()))
      || this.say(changed);
}

export const { writeShoppingList, buyItem, removeItem } = new MarketItemOperations(MarketItem);
