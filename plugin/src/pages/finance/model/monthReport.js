// The selected month's figures, budget bars and recent transactions on the Finance page.
import { d, t } from "#/shared/i18n/index.js";
import { dm } from "#/shared/lib/dates.js";
import { money } from "#/shared/lib/format.js";
import { Ledger } from "#/entities/ledger/index.js";
import { category } from "../lib/category.js";

// palette cycled across categories, in ui token order
const PALETTE = ["--ui-accent-soft", "--ui-emphasis", "--ui-primary",
  "--ui-text-on-backdrop", "--ui-secondary",
  "--ui-accent", "--ui-emphasis-strong", "--ui-primary-soft"];

export class MonthReport {
  constructor({ ledger, budgets, months }, current, totalsByMonth) {
    this.current = current;
    this.months = months;
    this.index = months.indexOf(current);
    this.budgets = budgets;
    this.month = new Ledger(ledger[current]);
    this.amounts = totalsByMonth[current];
    this.spending = months.slice(Math.max(0, this.index - 5), this.index + 1)
      .map(month => ({ month, spent: totalsByMonth[month].spent }));
  }

  get title() {
    return d(this.current + "-01", { year: "numeric", month: "long", timeZone: "UTC" });
  }

  get prev() { return this.months[this.index - 1] ?? null; }
  get next() { return this.months[this.index + 1] ?? null; }

  get totals() {
    const { spent, income } = this.amounts;
    const net = income - spent;

    return [
      { label: t("widgets.finance.spent"), value: money(spent), sign: "neg" },
      { label: t("widgets.finance.received"), value: money(income), sign: "pos" },
      { label: t("widgets.finance.net"), value: money(net), sign: net < 0 ? "neg" : "pos" },
    ];
  }

  get transfers() {
    return this.amounts.transfers > 0 ? money(this.amounts.transfers) : null;
  }

  get categories() {
    const sorted = Object.entries(this.amounts.categories).sort((a, b) => b[1] - a[1]);

    return sorted.map(([name, value], i) =>
      category(name, value, sorted[0][1], PALETTE[i % PALETTE.length], this.budgets[name]));
  }

  get trend() {
    if (this.spending.length < 2) return [];
    const peak = Math.max(...this.spending.map(row => row.spent), 1);

    return this.spending.map(({ month, spent }) => ({
      month, current: month === this.current, height: Math.max(spent / peak * 100, 3),
      sum: money(spent), label: d(month + "-01", { month: "short", timeZone: "UTC" }).toLowerCase(),
    }));
  }

  get latest() {
    return this.month.transactions
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 8)
      .map((row, key) => ({
        key, date: dm(row.date), text: `${row.category} · ${row.description}`,
        sum: money(row.amount),
      }));
  }
}
