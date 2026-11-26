// Join shopping entries to catalog products for the list, history and supply forecast.
import { MARKET_LIST } from "#/shared/config/index.js";
import { readJson } from "#/shared/vault/index.js";
import { MarketItem } from "./marketItem.js";
import { historyOf, marketChoices, openKeys } from "./history.js";
import { activeItems, readItems } from "./repository/items.js";

export function marketOf(entries, records) {
  const all = [...entries].map(([id, entry]) => new MarketItem(entry, id, records[entry.item]));
  const items = all.filter(item => !item.product?.deleted);
  const purchases = historyOf(all);

  return {
    records: activeItems(records), items, purchases,
    history: purchases.filter(p => !records[p.id]?.deleted), open: openKeys(items),
  };
}

export async function foodProducts(options) {
  const records = await readItems(options);

  return Object.entries(records).filter(([, p]) => p.type === "food")
    .map(([id, p]) => ({
      id, name: p.name, marks: p.marks ?? [], ...(p.deleted && { deleted: true }),
    }));
}

// what the market's ＋ searches: everything bought before or in the catalog, the most bought first
export async function readMarketChoices() {
  const [entries, catalog] = await Promise.all([
    readJson(MARKET_LIST, {}), readItems({ includeDeleted: true }),
  ]);
  const { history, open, records } = marketOf(Object.entries(entries), catalog);

  return marketChoices(history, open, records);
}
