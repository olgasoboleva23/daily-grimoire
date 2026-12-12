import { test } from "node:test";
import assert from "node:assert/strict";
import { useSettingsStore, applyConfig } from "#/shared/config/index.js";
import { Task, taskContract } from "#/entities/task/index.js";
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
    assert.equal(new Task("- [ ] 1", null, { difficulty: "none" }).xp, 0);
    assert.equal(settingsStore.difficulties.find(d => d.key === "none").gold, 2);
    assert.deepEqual(toConfig(settingsValues(settingsStore)).difficulties.none, { xp: 0, gold: 2 });
  } finally {
    applyConfig();
  }
});

test("No XP has no HP effect; existing difficulty HP amounts stay unchanged", () => {
  applyConfig();
  const missed = ["none", "easy", "medium", "hard", "epic"].map(difficulty => new Task("- [ ] 1", null, { difficulty }));
  const doneToday = [missed[0]];
  assert.deepEqual(vitals({ missed, doneToday }), { hp: 30, hpMax: 50, damage: 20, heal: 0 });
});

test("a parent earns No XP even with a former difficulty, and a leaf earns its own XP", () => {
  applyConfig();
  const parent = { area: "body", difficulty: "hard", subtasks: [2] };
  const leaf = { area: "rest", difficulty: "medium" };
  assert.equal(new Task("- [ ] 1", null, parent).area, null);
  assert.equal(taskContract.task(leaf, parent).value.area, null);
  assert.equal(taskContract.task({ ...leaf, subtasks: [] }, parent).value.area, "rest");
  assert.equal(taskContract.hasRequiredFields({ subtasks: [2] }), true);
  assert.equal(taskContract.hasRequiredFields({ difficulty: "none" }), false);
  assert.equal(new Task("- [x] 1", null, parent).xp, 0);
  assert.equal(new Task("    - [x] 2", null, leaf).xp, settingsStore.xpMap.medium);
  assert.equal(taskContract.task(parent).value.difficulty, "none");
  assert.equal(taskContract.task(leaf, parent).value.difficulty, "none");
  assert.equal(taskContract.task({ ...leaf, subtasks: [] }, parent).value.difficulty, "medium");
});
