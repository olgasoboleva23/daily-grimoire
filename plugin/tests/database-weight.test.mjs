import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "#/shared/db/connection.js";
import { query } from "#/shared/db/query.js";
import { logWeight, readWeightHistory, readWeightWindow, WeightLog, weightRevision } from "#/entities/weight/index.js";
import { testDatabase } from "./stubs/database.mjs";

test("the chart reads its inclusive dates and the two measurements needed for a sparse weekly change", async t => {
  await testDatabase(t);
  const window = () => readWeightWindow("2026-03-01", "2026-03-31");
  assert.deepEqual(await window(), []);

  const input = [
    ["w6", "2026-04-20", 75], ["w2", "2026-03-01", 72], ["w1", "2026-01-01", 77],
    ["w3", "2026-03-31", 73], ["w4", "2026-04-12", 74], ["w8", "2026-04-12", 74.5],
    ["w5", "2026-04-18", 76], ["w7", "2026-04-20", 73.5],
  ];
  await database.write(db => {
    for (const row of input) db.run("INSERT INTO weight_measurements(id,date,kg) VALUES (?,?,?)", row);
    return true;
  }, "weight");

  const records = await window();
  assert.deepEqual(records, [
    { date: "2026-03-01", kg: 72 }, { date: "2026-03-31", kg: 73 },
    { date: "2026-04-12", kg: 74.5 }, { date: "2026-04-20", kg: 73.5 },
  ]);
  assert.equal(new WeightLog(records).weekChange, -1);
  const expected = input.map(([, date, kg]) => ({ date, kg })).sort((a, b) => a.date.localeCompare(b.date));
  assert.deepEqual(await readWeightHistory(), expected);
  assert.deepEqual(await readWeightWindow("2026-01-01", "2026-04-20"), expected);
});

test("a daily save updates the original ID and publishes only after writing the database", async t => {
  const { io, image } = await testDatabase(t);
  let day = "2026-09-30";
  globalThis.window = { moment: () => ({ format: () => day }) };
  t.after(() => { delete globalThis.window; });
  await database.write(db => {
    db.run(`INSERT INTO weight_measurements(id,date,kg) VALUES
      ('w0004','2026-09-30',70),('custom','2026-09-30',72)`);
    return true;
  }, "weight");

  const revision = weightRevision.value;
  assert.equal(await logWeight("0"), false);
  assert.equal(await logWeight("71,5"), true);
  day = "2026-10-01";
  await Promise.all([logWeight(69), logWeight(68)]);
  const rows = () => database.read(db => query(db, "SELECT id,date,kg FROM weight_measurements ORDER BY rowid"));
  const saved = await rows();
  assert.deepEqual(saved, [
    { id: "w0004", date: "2026-09-30", kg: 71.5 },
    { id: "custom", date: "2026-09-30", kg: 72 },
    { id: "w5", date: "2026-10-01", kg: 68 },
  ]);
  assert.equal(weightRevision.value, revision + 3);
  const savedImage = image();
  io.failing = 1;
  await assert.rejects(logWeight(66), /disk/);
  assert.equal(image(), savedImage);
  assert.equal(weightRevision.value, revision + 3);
  assert.deepEqual(await rows(), saved);
});
