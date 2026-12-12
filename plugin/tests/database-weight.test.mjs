import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "#/shared/db/connection.js";
import { query } from "./stubs/query.mjs";
import { logWeight, Measurement, WeightLog } from "#/entities/weight/index.js";
import { testDatabase } from "./stubs/database.mjs";

test("the chart reads its inclusive dates and the two measurements needed for a sparse weekly change", async t => {
  await testDatabase(t);
  const range = () => Measurement.read(() => Measurement.readRange({ from: "2026-03-01", to: "2026-03-31" }));
  assert.deepEqual(await range(), []);

  const input = [
    [6, "2026-04-20", 75], [2, "2026-03-01", 72], [1, "2026-01-01", 77],
    [3, "2026-03-31", 73], [4, "2026-04-12", 74], [8, "2026-04-12", 74.5],
    [5, "2026-04-18", 76], [7, "2026-04-20", 73.5],
  ];
  await database.write(db => {
    for (const row of input) db.run("INSERT INTO weight_measurements(id,date,kg) VALUES (?,?,?)", row);
    return true;
  }, "weight");

  const records = await range();
  assert.deepEqual(records, [
    { id: 2, date: "2026-03-01", kg: 72 }, { id: 3, date: "2026-03-31", kg: 73 },
    { id: 8, date: "2026-04-12", kg: 74.5 }, { id: 7, date: "2026-04-20", kg: 73.5 },
  ]);
  assert.equal(new WeightLog(records).weekChange, -1);
  const expected = input.map(([id, date, kg]) => ({ id, date, kg })).sort((a, b) => a.date.localeCompare(b.date));
  assert.deepEqual(await Measurement.history(), expected);
  assert.deepEqual(await Measurement.read(() => Measurement.readRange({ from: "2026-01-01", to: "2026-04-20" })), expected);
});

test("a daily save updates the original ID and publishes only after writing the database", async t => {
  const { io, image } = await testDatabase(t);
  let day = "2026-09-30";
  globalThis.window = { moment: () => ({ format: () => day }) };
  t.after(() => { delete globalThis.window; });
  await database.write(db => {
    db.run(`INSERT INTO weight_measurements(id,date,kg) VALUES
      (4,'2026-09-30',70),(7,'2026-09-30',72)`);
    return true;
  }, "weight");

  let changes = 0;
  t.after(Measurement.subscribe(() => { changes++; }));
  await Measurement.read(() => {});
  const initial = changes;
  assert.equal(await logWeight("0"), false);
  assert.equal(await logWeight("71,5"), true);
  day = "2026-10-01";
  await Promise.all([logWeight(69), logWeight(68)]);
  const rows = () => database.read(db => query(db, "SELECT id,date,kg FROM weight_measurements ORDER BY rowid"));
  const saved = await rows();
  assert.deepEqual(saved, [
    { id: 4, date: "2026-09-30", kg: 71.5 },
    { id: 7, date: "2026-09-30", kg: 72 },
    { id: 8, date: "2026-10-01", kg: 68 },
  ]);
  assert.equal(changes, initial + 3);
  const savedImage = image();
  io.failing = 1;
  await assert.rejects(logWeight(66), /disk/);
  assert.equal(image(), savedImage);
  assert.equal(changes, initial + 3);
  assert.deepEqual(await rows(), saved);
});

test("saving a removed measurement does not recreate it or update a different row", async t => {
  await testDatabase(t);
  const date = "2025-02-01";
  await database.write(db => {
    db.run("INSERT INTO weight_measurements(id,date,kg) VALUES (?,?,?)", [8, date, 61]);
    return true;
  }, "weight");

  assert.equal(await logWeight(62, 3, date), false);
  assert.deepEqual(await Measurement.history(), [{ id: 8, date, kg: 61 }]);
});
