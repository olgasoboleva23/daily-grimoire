import { test } from "node:test";
import assert from "node:assert/strict";
import { TaskGroup } from "#/entities/task/model/taskGroup.js";

test("Friday's outcome follows its own children even when Sunday has the same task ID", () => {
  const records = { t1: { subtasks: ["t2", "t3"] }, t2: {}, t3: {} };
  const lines = [
    "- [ ] t1 [due:: 2026-11-13]",
    "    - [ ] t2 [due:: 2026-11-13]",
    "    - [x] t3 [due:: 2026-11-13] [completion:: 2026-11-13]",
    "- [ ] t3 [due:: 2026-11-15]",
  ];
  for (const [training, outcome] of [
    [lines[1], null],
    ["    - [-] t2 [due:: 2026-11-13] [cancelled:: 2026-11-13]", { status: "skipped" }],
    ["    - [x] t2 [due:: 2026-11-13] [completion:: 2026-11-14]", { status: "done", date: "2026-11-14" }],
  ]) {
    const { start, end, selected, parents: [friday] } = TaskGroup.at(lines, 1);
    assert.deepEqual([start, end], [0, 3]);
    assert.deepEqual(friday.replaceChild(selected, [new TaskGroup(training)], records), { outcome, detached: [] });
  }
  assert.deepEqual(TaskGroup.at(lines, 3).parents, []);
});
