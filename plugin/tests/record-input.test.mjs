// Record operations validate input before changing stored data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { markDay, saveCycleDate } from "#/entities/cycle/index.js";
import { createDoc, KINDS } from "#/entities/doc/index.js";
import { buy } from "#/entities/shop/index.js";
import { logBody, logWeight, removeJournal } from "#/entities/weight/index.js";
import { testDatabase, seedMeasurements, readMeasurements } from "./stubs/database.mjs";
import { CycleBoundary } from "#/entities/cycle/model/cycleBoundary.js";

globalThis.window ??= {};
window.moment = () => ({ format: () => "2026-11-08" });
const journal = 1;

for (const [name, change] of [
  ["cycle boundary", () => markDay("other", "2026-11-08")],
  ["cycle date", () => markDay("start", "2026-02-30")],
  ["journal level", () => logBody(journal, 4, [])],
  ["journal reasons", () => logBody(journal, 1, [null])],
  ["missing journal", () => removeJournal(2)],
  ["reward price", () => buy("Tea", NaN, "2026-11-08")],
  ["document title", () => createDoc(KINDS.recipe, { title: "" })],
]) {
  test(`an invalid ${name} is reported and leaves vault files untouched`, async t => {
    const { files } = await testDatabase(t);
    await seedMeasurements({}, { [journal]: { name: "Example", reasons: [], lag: 0, entries: {} } });
    const original = structuredClone(files);
    Notice.last = "";
    await change();
    assert.deepEqual(files, original);
    assert.ok(Notice.last);
  });
}

test("cycle buttons use the latest start and record each boundary only once", async t => {
  await testDatabase(t);
  const day = "2026-11-08";
  const boundary = { kind: "end", start: day, startId: 1, day };
  assert.deepEqual(await Promise.all([
    markDay("start", day), saveCycleDate(boundary, day), saveCycleDate(boundary, day),
  ]), [true, true, false]);
  assert.equal(await markDay("start", day), false);
  assert.match(Notice.last, /already has this mark/);
  assert.deepEqual(await CycleBoundary.all(), [
    { id: 1, kind: "start", date: day }, { id: 2, kind: "end", date: day },
  ]);
});

test("zero weight leaves the existing measurement untouched", async t => {
  const weights = { 1: { date: "2026-11-08", kg: 70 } };
  await testDatabase(t);
  await seedMeasurements(weights);
  Notice.last = "";
  assert.equal(await logWeight(0), false);
  assert.match(Notice.last, /weight greater than zero/);
  assert.deepEqual((await readMeasurements()).weights, weights);
});

test("two first measurements on the same date create one row and keep the last value", async t => {
  await testDatabase(t);
  assert.deepEqual(await Promise.all([logWeight(65), logWeight(66)]), [true, true]);
  assert.deepEqual((await readMeasurements()).weights, { 1: { date: "2026-11-08", kg: 66 } });
});
