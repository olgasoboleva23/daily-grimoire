// The selected month and its visible trend on the Finance page.
import { Ledger } from "#/entities/ledger/index.js";

export function monthReport(ledger, months, current) {
  const month = new Ledger(ledger[current] ?? []), totals = month.totals;
  const index = months.indexOf(current);
  const trend = months.slice(Math.max(0, index - 5), index + 1)
    .map(month => ({ month, spent: new Ledger(ledger[month]).totals.spent }));

  return {
    totals, index, net: totals.income - totals.spent,
    categories: Object.entries(totals.categories).sort((a, b) => b[1] - a[1]),
    trend, peak: Math.max(...trend.map(t => t.spent), 1),
    latest: month.transactions
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 8),
  };
}
