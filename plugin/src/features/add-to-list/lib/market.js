// Category labels and ranked catalog choices for the add-to-list search.
import {
  marketCats, Market, useProductCatalogStore, useShoppingListStore,
} from "#/entities/product/index.js";

export const catLabel = type => marketCats.find(c => c.type === type)?.label ?? type;

export function marketChoices(history, open, records) {
  const by = Object.fromEntries(Object.entries(records ?? {}).map(([id, r]) => [id, {
    id: Number(id), name: r.name, type: r.type, buys: 0, last: "", onList: open.has(Number(id)),
  }]));

  for (const [key, h] of history.byItem) {
    by[key] = {
      ...h.id ? { id: h.id } : {},
      name: h.name.trim(),
      type: h.type,
      buys: (by[key]?.buys ?? 0) + 1,
      last: h.date,
      onList: open.has(key),
    };
  }

  const rank = type => marketCats.findIndex(c => c.type === type) >>> 0;

  return Object.values(by).sort((a, b) =>
    rank(a.type) - rank(b.type) || b.buys - a.buys || b.last.localeCompare(a.last));
}

export async function readMarketChoices() {
  const { products, activeProducts } = useProductCatalogStore();
  const market = new Market(useShoppingListStore().entries, products);

  return marketChoices(market.history, market.open, activeProducts);
}
