import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { ok, fail } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";

test("the operation reports the input problem and skips the write", () => {
  const operations = new RecordOperations();
  assert.equal(operations.apply(fail("choose a count"), assert.fail), false);
  assert.equal(Notice.last, "✦ choose a count");
});

test("a missing record is reported before its fields are checked", () => {
  const operations = new RecordOperations();
  assert.deepEqual(operations.checkRecord(null, assert.fail), fail("that record is gone"));
});

test("an editor checks its original fields and accepts independent changes", () => {
  const operations = new RecordOperations(null, record => record.name);
  const before = { name: "First", visits: 0 };
  const current = { name: "First", visits: 1 };

  assert.deepEqual(operations.checkRecord(current, ok, { before }), ok(current));
  assert.deepEqual(operations.checkRecord({ ...current, name: "Other editor" }, assert.fail,
    { before }), fail("that record changed"));
});
