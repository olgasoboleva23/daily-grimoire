// The transaction totals and non-transfer rows of one month.
import { RecordModel } from "#/shared/lib/recordModel.js";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];

// transfers move money between your own accounts or split bills: not spending or income
const TRANSFER = "Переводы";

export class Ledger extends RecordModel {
  get rows() { return this.record; }

  get transactions() { return this.rows.filter(row => row.category !== TRANSFER); }

  get totals() {
    const totals = { spent: 0, income: 0, transfers: 0, categories: {} };

    for (const row of this.rows) {
      if (row.category === TRANSFER) totals.transfers += Math.abs(row.amount);
      else if (row.amount < 0) {
        totals.spent += -row.amount;
        totals.categories[row.category] = (totals.categories[row.category] ?? 0) + -row.amount;
      }
      else totals.income += row.amount;
    }

    return totals;
  }
}
