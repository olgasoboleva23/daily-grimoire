// Record operations validate input before changing a vault file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { markDay, saveCycleDate } from "#/entities/cycle/index.js";
import { createDoc, KINDS } from "#/entities/doc/index.js";
import { buy } from "#/entities/shop/index.js";
import { logBody, logWeight, removeJournal } from "#/entities/weight/index.js";
import { CYCLE_JSON, JOURNALS_JSON, WEIGHT_JSON } from "#/shared/config/index.js";

globalThis.window ??= {};
window.moment = () => ({ format: () => "2026-11-08" });
const journal = "j1";

for (const [name, change] of [
  ["cycle boundary", () => markDay("other", "2026-11-08")],
  ["cycle date", () => markDay("start", "2026-02-30")],
  ["journal level", () => logBody(journal, 4, [])],
  ["journal reasons", () => logBody(journal, 1, [null])],
  ["missing journal", () => removeJournal("j2")],
  ["reward price", () => buy("Tea", NaN, "2026-11-08")],
  ["document title", () => createDoc(KINDS.recipe, { title: "" })],
]) {
  test(`an invalid ${name} is reported and leaves vault files untouched`, async () => {
    const original = { [JOURNALS_JSON]: JSON.stringify({
      [journal]: { name: "Example", reasons: [], lag: 0, entries: {} },
    }) };
    const { files } = vault({ ...original });
    Notice.last = "";
    await change();
    assert.deepEqual(files, original);
    assert.ok(Notice.last);
  });
}

test("cycle buttons use the latest start and record each boundary only once", async () => {
  const { files } = vault({});
  const day = "2026-11-08";
  const boundary = { kind: "end", start: day, day };
  assert.deepEqual(await Promise.all([
    markDay("start", day), saveCycleDate(boundary, day), saveCycleDate(boundary, day),
  ]), [true, true, false]);
  assert.deepEqual(JSON.parse(files[CYCLE_JSON]), {
    c1: { kind: "start", date: day }, c2: { kind: "end", date: day },
  });
});

test("zero weight leaves the existing measurement untouched", async () => {
  const { files } = vault({ [WEIGHT_JSON]: JSON.stringify({ w1: { date: "2026-11-08", kg: 70 } }) });
  Notice.last = "";
  assert.equal(await logWeight(0), false);
  assert.match(Notice.last, /weight greater than zero/);
  assert.equal(files[WEIGHT_JSON], JSON.stringify({ w1: { date: "2026-11-08", kg: 70 } }));
});

test("two first measurements on the same date create one file and keep the last value", async () => {
  const { files, app } = vault({});
  const create = app.vault.create;
  app.vault.create = async (path, text) => {
    await new Promise(resolve => setTimeout(resolve, 1));
    if (path in files) throw Error("file already exists");
    return create(path, text);
  };
  assert.deepEqual(await Promise.all([logWeight(65), logWeight(66)]), [true, true]);
  assert.deepEqual(JSON.parse(files[WEIGHT_JSON]), { w1: { date: "2026-11-08", kg: 66 } });
});
