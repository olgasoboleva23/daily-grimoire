// Parse a monthly Markdown ledger into plain transaction records.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { amount as toAmount } from "#/shared/lib/format.js";

const transaction = v.pipe(v.strictTuple([
  v.pipe(v.string(), v.check(date => date !== "date" && !/^[-:\s]+$/.test(date))),
  v.string(), v.pipe(v.string(), v.transform(toAmount), v.number()), v.string(), v.string(),
]), v.transform(([date, time, amount, category, description]) =>
  ({ date, time, amount, category, description })));

export function parseLedger(text) {
  const rows = [];

  for (const line of text.split("\n")) {
    const t = line.trim();

    if (!t.startsWith("|")) continue;
    const cells = t.slice(1, -1).split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));

    const row = check(transaction, cells);

    if (row.valid) rows.push(row.value);
  }

  return rows;
}
