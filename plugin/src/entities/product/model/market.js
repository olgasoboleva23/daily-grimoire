// Join shopping entries to catalog products for open items, history and forecasts.
import { MarketItem } from "./marketItem.js";
import { MarketHistory } from "./marketHistory.js";
import { activeItems } from "./repository/items.js";

export class Market {
  constructor(entries, products) {
    const catalog = products ?? {};
    const all = Object.entries(entries ?? {})
      .map(([id, entry]) => new MarketItem(entry, Number(id), catalog[entry.item]));

    this.missing = entries === null;
    this.records = activeItems(catalog);
    this.items = all.filter(item => !item.product?.deleted);
    this.purchases = all.filter(i => i.isDone && i.doneOn)
      .map(i => ({ id: i.item, name: i.name, type: i.type, date: i.doneOn }));
    this.history = new MarketHistory(this.purchases.filter(p => !catalog[p.id]?.deleted));
    this.open = new Set(this.items.filter(i => i.isOpen).map(i => i.item));
  }
}
