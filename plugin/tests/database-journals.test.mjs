import { JournalEntryReason } from "#/entities/weight/model/journalEntryReason.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { journal_entry_reasons as selections, journal_reasons as reasons } from "#/shared/db/tables.js";
import { eq } from "drizzle-orm";
import { Journal } from "#/entities/weight/index.js";
import { createJournal, logBody, readJournalHistory, readJournalRange, removeJournal } from "#/entities/weight/operation/journal.js";
import { testDatabase } from "./stubs/database.mjs";

test("a food week uses each journal's own lag; the dashboard reads its extra selected day", async t => {
  await testDatabase(t);
  const later = await createJournal({ name: "Later", lag: 2, reasons: [] });
  const earlier = await createJournal({ name: "Earlier", lag: -1, reasons: [] });
  for (const id of [later, earlier]) {
    for (const day of ["03", "04", "05", "06", "07", "10", "11", "12", "13", "14", "25"])
      await logBody(id, 1, [day], `2026-12-${day}`);
  }
  const week = { from: "2026-12-05", to: "2026-12-11" };
  const dates = journal => [...journal.entries.keys()].map(day => day.slice(-2)).sort();
  const food = await Journal.read(() => readJournalRange({ ...week, food: true }));
  assert.deepEqual(food.map(journal => journal.id), [earlier, later]);
  assert.deepEqual(food.map(dates), [["04", "05", "06", "07", "10"], ["07", "10", "11", "12", "13"]]);
  const dashboard = await Journal.read(() => readJournalRange({ ...week, day: "2026-12-25" }));
  assert.deepEqual(dashboard.map(dates), Array(2).fill(["05", "06", "07", "10", "11", "25"]));
});

test("edits affect one journal day; soft deletion retains its history and reserves its ID", async t => {
  const { image } = await testDatabase(t);
  const id = await createJournal({ name: "  Journal ", lag: 0, reasons: [" b ", "a", "", "a"] });
  const [journal] = await Journal.read(readJournalRange);
  assert.deepEqual(journal, { id, name: "Journal", lag: 0, reasons: ["b", "a", "a"], entries: new Map() });
  await logBody(id, 3, ["old"], "2026-12-11");
  await logBody(id, 1, ["custom"], "2020-01-01");
  await logBody(id, 0, ["custom, text", "a", "a"], "2026-12-11");
  const history = [
    { id: 2, date: "2020-01-01", level: 1, reasons: ["custom"] },
    { id: 1, date: "2026-12-11", level: 0, reasons: ["custom, text", "a", "a"] },
  ];
  assert.deepEqual(await readJournalHistory(id), history);
  const saved = image();
  assert.equal(await logBody(id, 4, [], "2026-12-11"), false);
  assert.equal(await logBody(id, 0, ["a"], "2026-02-31"), false);
  assert.equal(await createJournal({ name: "   ", lag: 0, reasons: [] }), false);
  assert.equal(image(), saved);
  assert.equal(await removeJournal(id), true);
  assert.deepEqual(await Journal.read(readJournalRange), []);
  assert.equal(await logBody(id, 2, [], "2026-12-11"), false);
  assert.deepEqual(await readJournalHistory(id), history);
  assert.equal(await createJournal({ name: "Next", lag: 0, reasons: [] }), 2);
});

test("reason links keep their row IDs when an earlier reason is removed and duplicates move", async t => {
  await testDatabase(t);
  const journal = await createJournal({ name: "Skin", lag: 0, reasons: ["A", "B", "B", "C"] });
  const date = "2026-12-12";
  const links = () => Journal.read(() =>
    JournalEntryReason.select({ id: selections.id, label: reasons.label })
      .innerJoin(reasons, eq(reasons.id, selections.reason_id)).orderBy(selections.position).all());

  await logBody(journal, 1, ["A", "B", "B", "C"], date);
  const [, firstB, secondB, c] = await links();
  await logBody(journal, 2, ["C", "B", "B"], date);
  assert.deepEqual(await links(), [c, firstB, secondB]);
});
