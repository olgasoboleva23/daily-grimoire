// Parse a monthly Markdown ledger into plain transaction records.
import { amount } from "#/shared/lib/format.js";
import * as schema from "./ledger.yaml";

export function parseLedger(text) {
  const rows = [];

  for (const line of text.split("\n")) {
    const t = line.trim();

    if (!t.startsWith("|")) continue;
    const cells = t.slice(1, -1).split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));
    cells[2] = amount(cells[2]);
    if (schema.transaction(cells)) {
      const [date, time, amount, category, description] = cells;
      rows.push({ date, time, amount, category, description });
    }
  }

  return rows;
}
