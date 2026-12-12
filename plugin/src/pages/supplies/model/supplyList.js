// Repeat purchases grouped by category, with their usual interval and shopping-list status.
import { t } from "#/shared/i18n/index.js";
import { catOf, groupByCategory } from "#/entities/product/index.js";

export class SupplyList {
  constructor(market, today) {
    this.market = market;
    this.today = today;
  }

  get groups() {
    const stats = this.market.history.supplyStats(this.today);

    return groupByCategory(stats, s => catOf(s.type), s => {
      const listed = this.market.open.has(s.id ?? s.name);
      const info = listed ? t("widgets.supplies.inList")
        : s.avg
          ? t("widgets.supplies.since", { since: s.since, avg: s.avg, due: s.due ? " ⏳" : "" })
        : t("widgets.supplies.buys", { count: s.buys });

      return { id: s.id, name: s.name, type: s.type, due: s.due, listed, info };
    });
  }
}
