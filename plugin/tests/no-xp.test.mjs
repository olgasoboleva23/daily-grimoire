import { test } from "node:test";
import assert from "node:assert/strict";
import { useSettingsStore, applyConfig } from "#/shared/config/index.js";
import { Task, TaskContract } from "#/entities/task/index.js";
import { vitals } from "#/widgets/xp/lib/xp.js";
import { settingsValues, toConfig } from "#/features/save-settings/index.js";

const settingsStore = useSettingsStore();

test("No XP keeps experience at zero and allows configuring gold", () => {
  try {
    applyConfig();
    const noXp = settingsStore.difficulties.find(d => d.key === "none");
    assert.ok(noXp);
    assert.equal(noXp.xp, 0);
    assert.equal(noXp.gold, 0);
    applyConfig({ difficulties: { none: { xp: 50, gold: 2 } } });
    assert.equal(new Task({ difficulty: "none" }, 1).xp, 0);
    assert.equal(settingsStore.difficulties.find(d => d.key === "none").gold, 2);
    assert.deepEqual(toConfig(settingsValues(settingsStore)).difficulties.none, { xp: 0, gold: 2 });
  } finally {
    applyConfig();
  }
});

test("No XP has no HP effect; existing difficulty HP amounts stay unchanged", () => {
  applyConfig();
  const missed = ["none", "easy", "medium", "hard", "epic"].map(difficulty => ({ task: new Task({ difficulty }, 1) }));
  const doneToday = [missed[0]];
  assert.deepEqual(vitals({ missed, doneToday }), { hp: 30, hpMax: 50, damage: 20, heal: 0 });
});

test("a parent earns No XP even with a former difficulty, and a leaf earns its own XP", () => {
  applyConfig();
  const parent = { area: "body", difficulty: "hard", subtasks: [2] };
  const leaf = { area: "rest", difficulty: "medium" };
  assert.equal(new Task(parent, 1).area, null);
  assert.equal(TaskContract.update(leaf, parent).value.area, null);
  assert.equal(TaskContract.update({ ...leaf, subtasks: [] }, parent).value.area, "rest");
  assert.equal(TaskContract.hasRequiredFields({ subtasks: [2] }), true);
  assert.equal(TaskContract.hasRequiredFields({ difficulty: "none" }), false);
  assert.equal(new Task(parent, 1).xp, 0);
  assert.equal(new Task(leaf, 1).xp, settingsStore.xpMap.medium);
  assert.equal(TaskContract.create(parent).value.difficulty, "none");
  assert.equal(TaskContract.update(leaf, parent).value.difficulty, "none");
  assert.equal(TaskContract.update({ ...leaf, subtasks: [] }, parent).value.difficulty, "medium");
});
