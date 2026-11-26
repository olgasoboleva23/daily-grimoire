// Load the market card with open items and supplies due for purchase.
import { MARKET_LIST } from "#/shared/config/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { groupByCategory, marketStore, supplyStats } from "#/entities/product/index.js";

export async function loadCelestialMarket() {
  const mkt = marketStore.market.value;

  if (mkt.missing) return { missing: true, path: MARKET_LIST };
  const items = mkt.items.filter(i => i.isOpen);
  const row = i => ({
    listId: i.id, id: i.item, name: i.name, type: i.type, needs: i.needs,
  });
  const n = items.length;

  return {
    empty: !n, history: mkt.purchases.map(p => ({ date: p.date, value: p.name })),
    left: `${n} item${n === 1 ? "" : "s"} left`,
    groups: groupByCategory(items, i => i.category, row),
    soon: supplyStats(mkt.history, todayYmd()).filter(s => s.due && !mkt.open.has(s.id ?? s.name))
      .map(s => s.name).join(", "),
  };
}
