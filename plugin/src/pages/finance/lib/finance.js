// Load the Finance page once so switching months only selects another report.
import { LEDGER } from "#/shared/config/index.js";
import { Ledger, loadLedger } from "#/entities/ledger/index.js";
import { MonthReport } from "../model/monthReport.js";

export async function loadFinance({ app }) {
  const data = await loadLedger(app);

  if (!data.months.length) return { empty: true, path: LEDGER };
  const totalsByMonth = Object.fromEntries(data.months.map(month =>
    [month, new Ledger(data.ledger[month]).totals]));
  const reports = data.months.map(month => [month, new MonthReport(data, month, totalsByMonth)]);

  return { start: data.start, byMonth: Object.fromEntries(reports) };
}
