// Pick an available ingredient or create a food product from the typed name.
import { t as tr } from "#/shared/i18n/index.js";
import { prepareFuzzySearch } from "obsidian";
import { app } from "#/shared/host/index.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { useProductCatalogStore } from "../model/store/product.js";
import { openNewProduct } from "./MarketItemWindow/open.js";

// a food product's id: picked, or a new one typed (its window first); null closed
export async function pickOrAddProduct(readMarks) {
  const items = useProductCatalogStore().foods;
  const pick = await Search.pick(app, tr("planning.market.chooseProduct"), query => {
    const q = query.trim();

    if (!q) return items;
    const match = prepareFuzzySearch(q);

    return [...items.filter(i => match(i.name)), { name: q, isNew: true }];
  }, (i, el) => el.createSpan({
    text: i.isNew ? tr("planning.market.newProductChoice", { name: i.name }) : i.name,
  }));

  return pick?.isNew ? openNewProduct(pick.name, readMarks) : pick?.id ?? null;
}
