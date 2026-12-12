// The open shopping rows, purchase history and supplies due today on the dashboard.
import { t } from "#/shared/i18n/index.js";
import { groupByCategory } from "#/entities/product/index.js";
import { totalAmounts } from "#/entities/dish/index.js";

export class MarketOverview {
  constructor(market, today) {
    const items = market.items.filter(item => item.isOpen);

    this.missing = market.missing;
    this.empty = !items.length;
    this.left = t("widgets.market.itemsLeft", { count: items.length });
    this.groups = groupByCategory(items, item => item.category, item => ({
      listId: item.id, id: item.item, name: item.name, type: item.type, needs: item.needs,
      total: item.needs.some(n => n.dish !== item.needs[0].dish)
        ? totalAmounts(item.needs.map(n => n.amount)) : "",
    }));
    this.history = market.purchases.map(p => ({ date: p.date, value: p.name }));
    this.soon = market.history.supplyStats(today)
      .filter(s => s.due && !market.open.has(s.id ?? s.name)).map(s => s.name).join(", ");
  }
}
