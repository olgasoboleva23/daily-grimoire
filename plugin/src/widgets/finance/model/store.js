// Monthly spending and income for the dashboard.
import { money } from "#/shared/lib/format.js";
import { Ledger, loadLedger, MONTHS } from "#/entities/ledger/index.js";

export async function loadFinanceLine({ app }) {
  const { ledger, months, start } = await loadLedger(app);

  if (!months.length) return { empty: true };
  const { spent, income } = new Ledger(ledger[start]).totals;

  return {
    month: MONTHS[Number(start.split("-")[1]) - 1],
    spent: money(spent),
    income: money(income),
  };
}
