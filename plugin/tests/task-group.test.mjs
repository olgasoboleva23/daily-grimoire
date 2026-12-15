import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureTaskRows } from "./stubs/task-data.mjs";
import { TaskGroup } from "#/entities/task/model/taskGroup.js";

test("Friday's outcome follows its own children even when Sunday has the same task ID", () => {
  const records = { 1: { subtasks: [2, 3] }, 2: {}, 3: {} };
  const lines = [
    "- [ ] 1 [due:: 2026-11-13]",
    "    - [ ] 2 [due:: 2026-11-13]",
    "    - [x] 3 [due:: 2026-11-13] [completion:: 2026-11-13]",
    "- [ ] 3 [due:: 2026-11-15]",
  ];
  for (const [training, outcome] of [
    [lines[1], null],
    ["    - [-] 2 [due:: 2026-11-13] [cancelled:: 2026-11-13]", { status: "skipped" }],
    ["    - [x] 2 [due:: 2026-11-13] [completion:: 2026-11-14]", { status: "done", date: "2026-11-14" }],
  ]) {
    const { selected, parents: [friday] } = TaskGroup.at(fixtureTaskRows(lines), 1);
    assert.deepEqual(friday.children.map(c => c.taskId), [2, 3]);
    assert.deepEqual(friday.replaceChild(selected, [new TaskGroup(fixtureTaskRows([training])[0])], records), { outcome, detached: [] });
  }
  assert.deepEqual(TaskGroup.at(fixtureTaskRows(lines), 3).parents, []);
});
