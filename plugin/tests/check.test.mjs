// Shared contract outcomes preserve the accepted value or the rejection reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as v from "valibot";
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

test("check returns the schema output, including transformations", () => {
  assert.deepEqual(check(v.pipe(v.string(), v.trim()), " tea "), ok("tea"));
});

test("check reports the path and Valibot message of the first type issue", () => {
  const schema = v.object({ meds: v.array(v.object({ name: v.string() })) });
  assert.deepEqual(check(schema, { meds: [{ name: 7 }, { name: null }] }),
    fail('meds.0.name: Invalid type: Expected string but received 7'));
});

test("check preserves a custom message without a path", () => {
  assert.deepEqual(check(v.pipe(v.string(), v.nonEmpty("enter a name")), ""), fail("enter a name"));
});
