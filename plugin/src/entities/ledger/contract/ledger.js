// Parse a monthly Markdown ledger into plain transaction records.
import { check } from "#/shared/lib/check.js";
import { amount } from "#/shared/lib/format.js";
import * as schema from "./ledger.yaml";

export class LedgerContract {
  static parse(text) {
    const rows = [];

    for (const line of text.split("\n")) {
      const t = line.trim();

      if (!t.startsWith("|")) continue;
      const cells = t.slice(1, -1).split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, "|"));

      if (cells.length !== 5) continue;
      const [date, time, price, category, description] = cells;
      const row = check(schema.transaction, {
        date, time, amount: amount(price), category, description,
      });

      if (row.valid) rows.push(row.value);
    }

    return rows;
  }
}
