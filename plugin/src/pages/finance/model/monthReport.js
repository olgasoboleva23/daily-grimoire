// The selected month's figures, budget bars and recent transactions on the Finance page.
import { dm } from "#/shared/lib/dates.js";
import { money } from "#/shared/lib/format.js";
import { Ledger, MONTHS } from "#/entities/ledger/index.js";
import { category } from "../lib/category.js";

const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec"];

// palette cycled across categories, in ui token order
const PALETTE = ["--ui-pink", "--ui-gold", "--ui-purple", "--ui-lavender", "--ui-blue",
  "--ui-pink-deep", "--ui-gold-deep", "--ui-purple-light"];

export class MonthReport {
  constructor({ ledger, budgets, months }, current) {
    this.current = current;
    this.months = months;
    this.index = months.indexOf(current);
    this.budgets = budgets;
    this.month = new Ledger(ledger[current]);
    this.amounts = this.month.totals;
    this.spending = months.slice(Math.max(0, this.index - 5), this.index + 1)
      .map(month => ({
        month,
        spent: month === current ? this.amounts.spent : new Ledger(ledger[month]).totals.spent,
      }));
  }

  get title() {
    const [year, month] = this.current.split("-");

    return `${MONTHS[Number(month) - 1]} ${year}`;
  }

  get prev() { return this.months[this.index - 1] ?? null; }
  get next() { return this.months[this.index + 1] ?? null; }

  get totals() {
    const { spent, income } = this.amounts;
    const net = income - spent;

    return [
      { label: "Spent", value: money(spent), sign: "neg" },
      { label: "Received", value: money(income), sign: "pos" },
      { label: "Net", value: money(net), sign: net < 0 ? "neg" : "pos" },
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
      sum: money(spent), label: MONTHS_SHORT[Number(month.split("-")[1]) - 1],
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
