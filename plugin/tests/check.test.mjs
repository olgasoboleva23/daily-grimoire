// Shared contract outcomes preserve the accepted value or the rejection reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import common from "#/shared/vault/files.yaml";
import cycle from "#/entities/cycle/contract/cycle.yaml";
import { check, ok, fail } from "#/shared/lib/check.js";

test("ok returns the accepted plain value without copying it", () => {
  const value = { name: "Example" };
  const result = ok(value);

  assert.deepEqual(result, { valid: true, value });
  assert.equal(result.value, value);
});

test("fail returns the problem for the operation or window", () => {
  assert.deepEqual(fail("enter a name"), { valid: false, problem: "enter a name" });
});

test("check returns the original value after validating its shape", () => {
  const input = { kind: "start", date: "2026-11-27" };
  assert.equal(check(cycle.entry, input).value, input);
});

test("check reports the path and the first validation error", () => {
  assert.deepEqual(check(cycle.records, { c1: { kind: "start", date: 7 }, c2: null }),
    fail("c1.date: must be string"));
  assert.deepEqual(check(cycle.records, { c1: { kind: "start" } }),
    fail("c1.date: must have required property 'date'"));
});

test("check preserves the message declared in YAML for the failing field", () => {
  assert.deepEqual(check(common.jsonObject, []), fail("expected a JSON object"));
  assert.deepEqual(check(common.storedRecords, { "a/b": null }), fail("a/b: expected a JSON object"));
});
