import { test } from "node:test";
import assert from "node:assert/strict";
import { journalOf } from "#/pages/projects/lib/projects.js";
import { addNote } from "#/pages/projects/operation/journal.js";
import { vault } from "./stubs/vault.mjs";

test("journal ownership survives a missing target and distinguishes shared tasks", () => {
  const owner = { kind: "project", id: 1 };
  const note = { owner, at: "2026-11-20T09:00", target: { kind: "task", id: 1 }, title: "", text: "session", link: "" };
  const state = { projects: new Map([[1, { name: "P", stages: [{ id: 1, name: "S", tasks: [1] }] }]]),
    notes: new Map([[2, note], [10, { ...note, target: owner }], [3, { ...note, owner: null }]]),
    tasks: new Map([[1, { name: "Practice" }]]) };
  assert.deepEqual(journalOf(1, state).map(x => x.heading), ["P", "Practice"]);
  state.tasks.get(1).name = "Updated";
  assert.equal(journalOf(1, state)[1].heading, "Updated");
  state.projects.get(1).stages = [];
  assert.equal(journalOf(1, state)[1].gone, true);
});

test("empty notes and missing links do not create a journal", async () => {
  const { files } = vault();
  const target = { kind: "project", id: 1 };
  assert.equal(await addNote({ owner: target, target, at: "2026-11-20T09:00" }), null);
  assert.equal(await addNote({ owner: target, target, at: "2026-11-20T09:00", link: "missing.md" }), null);
  assert.equal(Object.keys(files).length, 0);
});
