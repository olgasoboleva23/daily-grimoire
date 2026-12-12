import { RecordModel } from "#/shared/lib/recordModel.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { CycleBoundary } from "#/entities/cycle/model/cycleBoundary.js";
import { useTaskStore } from "#/entities/task/index.js";
import { TaskDefinition } from "#/entities/task/model/taskDefinition.js";
import { cycle_boundaries, tasks, task_occurrences } from "#/shared/db/tables.js";
import { testDatabase } from "./stubs/database.mjs";

const taskStore = useTaskStore();

const first = { kind: "start", date: "2026-12-01" };
const second = { kind: "end", date: "2026-12-05" };

test("a rejected replacement keeps both earlier and later subscribers on the accepted image", async t => {
  const { files, image } = await testDatabase(t);
  const firstId = await CycleBoundary.transaction(() =>
    RecordModel.insert(cycle_boundaries).values(first).returning({ id: cycle_boundaries.id }).get().id);
  const accepted = image();
  const notifications = [[], []];
  t.after(CycleBoundary.watch(rows => notifications[0].push(rows)));
  const stop = CycleBoundary.watch(() => {}, undefined, () => {
    const rows = CycleBoundary.all();
    if (rows.some(row => row.kind === "end")) throw new Error("unreadable replacement");
    return rows;
  });
  t.after(stop);
  t.after(CycleBoundary.watch(rows => notifications[1].push(rows)));
  await database.read(() => {});
  const previous = notifications.map(events => events[0]);

  const replacement = new (await initSqlJs()).Database(new Uint8Array(accepted));
  try {
    replacement.run("INSERT INTO cycle_boundaries(kind,date) VALUES(?,?)", [second.kind, second.date]);
    files[DATABASE] = replacement.export().buffer;
  } finally { replacement.close(); }

  await assert.rejects(database.refresh(), /unreadable replacement/);
  assert.deepEqual(await CycleBoundary.all(), [{ id: firstId, ...first }]);
  for (const [index, events] of notifications.entries()) {
    assert.equal(events.length, 1);
    assert.equal(events[0], previous[index]);
  }
  stop();
  await database.refresh();
  assert.equal((await CycleBoundary.all()).length, 2);
  for (const events of notifications) assert.equal(events[1][1].date, second.date);
});

test("a listener error cannot undo a durable save or prevent later listeners from updating", async t => {
  const { image } = await testDatabase(t);
  const before = image();
  const seen = [];
  const log = t.mock.method(console, "error", () => {});
  t.after(CycleBoundary.watch((rows, event) => {
    if (event?.kind === "saved") throw new Error("render failed");
  }));
  t.after(CycleBoundary.watch((rows, event) => { if (event?.kind === "saved") seen.push(rows); }));
  const id = await CycleBoundary.transaction(() =>
    RecordModel.insert(cycle_boundaries).values(first).returning({ id: cycle_boundaries.id }).get().id);
  const expected = [{ id, ...first }];

  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(seen, [expected]);
  assert.deepEqual(await CycleBoundary.all(), expected);
  assert.notEqual(image(), before);
  const saved = new (await initSqlJs()).Database(new Uint8Array(image()));
  try {
    assert.deepEqual(saved.exec("SELECT id,kind,date FROM cycle_boundaries")[0].values,
      [[id, first.kind, first.date]]);
  } finally { saved.close(); }
});

test("an unreadable task edit leaves the preceding database and task store intact", async t => {
  const { image } = await testDatabase(t);
  const before = image(), records = taskStore.records;
  await assert.rejects(TaskDefinition.transaction(() => {
    const { id } = RecordModel.insert(tasks).values({ is_archived: true }).returning({ id: tasks.id }).get();
    RecordModel.insert(task_occurrences).values({
      task_id: id, raw: "invalid archived line", status: " ", position: 0, is_archived: true,
    }).run();
    return id;
  }), /Invalid archived copies/);
  assert.equal(image(), before);
  assert.equal(taskStore.records, records);
  assert.deepEqual(await TaskDefinition.all(), []);
});
