// Monthly transaction notes in the vault.
import { LEDGER } from "#/shared/config/index.js";
import { LedgerContract } from "../../contract/ledger.js";
import { useRulesStore } from "../store/rules.js";

const rulesStore = useRulesStore();

// Finance and its dashboard card share parsed notes from the same vault.
const ledgerCache = new WeakMap();

// the pipe tables themselves (no Dataview fields): a cash row added by hand counts like an
// imported one
async function readLedger(app) {
  const listing = await app.vault.adapter.list(LEDGER).catch(() => null);

  if (!listing) return {};
  if (!ledgerCache.has(app.vault)) ledgerCache.set(app.vault, new Map());
  const parsed = ledgerCache.get(app.vault);
  const months = {};

  for (const file of listing.files.filter(f => f.endsWith(".md"))) {
    const mtime = (await app.vault.adapter.stat(file))?.mtime ?? null;

    if (!parsed.has(file) || mtime === null || parsed.get(file).mtime !== mtime) {
      parsed.set(file, { mtime, rows: LedgerContract.parse(await app.vault.adapter.read(file)) });
    }

    const { rows } = parsed.get(file);

    if (rows.length) months[file.slice(file.lastIndexOf("/") + 1, -3)] = rows;
  }

  return months;
}

// Start on this month when it has transactions, otherwise on the latest month.
export async function loadLedger(app) {
  const ledger = await readLedger(app);
  const months = Object.keys(ledger).sort();
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const start = months.includes(thisMonth) ? thisMonth : months.at(-1);

  return { ledger, budgets: rulesStore.budgets, months, start };
}
