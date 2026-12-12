import { test } from "node:test";
import assert from "node:assert/strict";
import { save } from "#/widgets/pomodoro/operation/pomodoro.js";
import { Pomodoro } from "#/widgets/pomodoro/model/pomodoro.js";
import { testDatabase } from "./stubs/database.mjs";

globalThis.window ??= {};
window.moment ??= () => ({ format: () => "2027-01-15" });

const state = { settings: { focusMin: 25, breakMin: 5 }, current: null, mini: true };

test("two saves at once: the later one keeps the minutes the earlier one added", async t => {
  await testDatabase(t);
  await Promise.all([save(state, 25), save({ ...state, mini: false })]);
  const { stats, mini } = await Pomodoro.all();
  assert.deepEqual([stats.minutes, stats.sessions, mini], [25, 1, false]);
});

test("a failed save: its minutes go with the next one, each session counted once", async t => {
  const { io } = await testDatabase(t);
  io.failing = 1;
  await assert.rejects(save(state, 25));
  await save(state, 25);
  const { stats } = await Pomodoro.all();
  assert.deepEqual([stats.sessions, stats.minutes], [2, 50]);
  await save(state);
  assert.deepEqual((await Pomodoro.all()).stats, stats);
});
