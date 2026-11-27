// Repeat purchases grouped by category, with their usual interval and shopping-list status.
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
      const info = listed ? "on the shopping list ✦"
        : s.avg ? `${s.since} of ~${s.avg} days${s.due ? " ⏳" : ""}`
        : `bought ${s.buys} times`;

      return { id: s.id, name: s.name, type: s.type, due: s.due, listed, info };
    });
  }
}
