import { sum } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { nextRecordId } from "#/shared/db/query.js";
import { Records } from "#/shared/db/records.js";
import { reward_purchases as table } from "#/shared/db/tables.js";

export const purchases = new Records(table, "purchases");

export const recordPurchase = (purchase, availableGold) => Collection.write("purchases", ({ orm }) => {
  const { spent } = orm.select({ spent: sum(table.price) }).from(table).get();

  if (availableGold() - Number(spent) < purchase.price) return false;
  orm.insert(table).values({ id: nextRecordId(orm, table, "p"), ...purchase }).run();
  return true;
});
