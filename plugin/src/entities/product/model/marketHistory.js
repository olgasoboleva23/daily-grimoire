// Purchases in date order and the intervals used to forecast the next purchase.
import { diffDays } from "#/shared/lib/dates.js";

export class MarketHistory {
  constructor(purchases) {
    this.purchases = purchases;
  }

  get byItem() {
    return [...this.purchases].sort((a, b) => a.date.localeCompare(b.date))
      .map(h => [h.id ?? h.name.trim().toLowerCase(), h]);
  }

  supplyStats(today) {
    const by = {};

    for (const [key, h] of this.byItem) {
      (by[key] ??= { id: h.id, name: h.id ? h.name : key, dates: [] }).dates.push(h.date);
      by[key].type = h.type;
    }

    const twice = Object.values(by).filter(x => x.dates.length >= 2);

    return twice.sort((a, b) => a.name.localeCompare(b.name)).map(x => {
      const gaps  = x.dates.slice(1).map((d, i) => diffDays(d, x.dates[i]));
      const avg   = x.dates.length >= 3
        ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
        : null;
      const since = diffDays(today, x.dates.at(-1));
      const due   = avg !== null && since >= avg * 0.85;

      return {
        ...x.id ? { id: x.id } : {}, name: x.name, type: x.type,
        buys: x.dates.length, avg, since, due,
      };
    });
  }
}
