import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./stubs/database.mjs";
import { database } from "#/shared/db/connection.js";
import { finance_rules } from "#/shared/db/tables.js";
import { Collection } from "#/shared/db/collection.js";
import { writePreferences } from "#/shared/db/preferences.js";
import { vault } from "./stubs/vault.mjs";
import { Ledger } from "#/entities/ledger/index.js";
import { loadFinance } from "#/pages/finance/lib/finance.js";
import { loadFinanceLine } from "#/widgets/finance/ui/index.vue";
import { DATABASE, LEDGER } from "#/shared/config/index.js";

const row = (d, sum) => `| ${d} | 10:00 | ${sum} | Food | shop |`;
const head = "| date | time | amount | category | description |\n| --- | --- | --- | --- | --- |\n";

// the stub's adapter: a folder listing, a modification time per file, and a count of the reads
function ledgerVault(files) {
  const v = vault(files), mtimes = {}, reads = [];
  const { adapter } = v.app.vault;
  const read = adapter.read;

  adapter.list = async () => ({ files: Object.keys(files).filter(f => f.startsWith(`${LEDGER}/`)) });
  adapter.stat = async p => ({ mtime: mtimes[p] ?? 1 });
  adapter.read = async p => { reads.push(p); return read(p); };
  return { ...v, mtimes, reads };
}

test("Finance: a month's note is read again only when it changed, the widgets share the read", async () => {
  const a = `${LEDGER}/2026-09.md`, b = `${LEDGER}/2026-10.md`;
  const { app, files, mtimes, reads } = ledgerVault({
    [a]: head + row("2026-09-02", "-100"), [b]: head + row("2026-10-02", "-200"),
  });

  await loadFinance({ app });
  await loadFinanceLine({ app });
  assert.deepEqual(reads, [a, b]);
  files[b] = head + row("2026-10-02", "-250");
  mtimes[b] = 2;
  const line = await loadFinanceLine({ app });
  assert.deepEqual(reads, [a, b, b]);
  assert.match(line.spent, /250/);
});

test("Finance: seven monthly reports total each month's transactions once", async t => {
  const months = Array.from({ length: 7 }, (_, i) => `2026-0${i + 1}`);
  const { app } = ledgerVault(Object.fromEntries(months.map((month, i) =>
    [`${LEDGER}/${month}.md`, head + row(`${month}-02`, -(i + 1) * 100)])));
  const totals = t.mock.getter(Ledger.prototype, "totals");
  const { byMonth } = await loadFinance({ app });

  assert.deepEqual(Object.keys(byMonth), months);
  assert.deepEqual(byMonth[months.at(-1)].spending.map(({ spent }) => spent), [200, 300, 400, 500, 600, 700]);
  assert.equal(totals.mock.callCount(), months.length);
});

test("Finance: two vaults with the same file path and modification time read their own rows", async () => {
  const path = `${LEDGER}/2026-09.md`;
  const first = ledgerVault({ [path]: head + row("2026-09-02", "-300") });
  await loadFinance({ app: first.app });
  const second = ledgerVault({ [path]: head + row("2026-09-02", "-800") });
  const line = await loadFinanceLine({ app: second.app });

  assert.match(line.spent, /800/);
});


test("Finance reads the synced budget for the same category as the ledger entry", async t => {
  const month = "2026-09";
  const fixture = ledgerVault({ [`${LEDGER}/${month}.md`]: head + row("2026-09-02", "-300") });
  const { image, files, app } = await testDatabase(t, fixture);
  const budget = value => Collection.write("finance-rules", reader =>
    writePreferences(reader, finance_rules, { budgets: { Food: value } }));

  await budget(200);
  const synced = image();
  await budget(600);
  assert.equal((await loadFinance({ app })).byMonth[month].categories[0].over, false);
  files[DATABASE] = synced;
  await database.refresh();
  const [category] = (await loadFinance({ app })).byMonth[month].categories;
  assert.equal(category.over, true);
  assert.match(category.amount, /150%/);
});
