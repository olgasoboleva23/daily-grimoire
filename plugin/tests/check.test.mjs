// Shared contract outcomes preserve the accepted value or the rejection reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import journal from "#/entities/weight/contract/journal.yaml";
import cycle from "#/entities/cycle/contract/cycle.yaml";
import food from "#/entities/food-log/contract/food.yaml";
import project from "#/entities/project/contract/project.yaml";
import { reactive } from "vue";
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

test("the project form returns its declared fields, defaults and trimmed name", () => {
  const form = reactive({ name: "  Atlas  ", editing: true });

  assert.deepEqual(check(project.project, form), ok({
    name: "Atlas", description: "", status: "active", cover: null,
  }));
  assert.deepEqual(form, { name: "  Atlas  ", editing: true });
  assert.deepEqual(check(project.name, form.name), ok("Atlas"));
});

test("rejected edits preserve the nested fields still visible in the form", () => {
  const form = reactive([{ icon: "  +  ", name: "  tea  ", editing: true }, { icon: "!" }]);

  assert.equal(check(food.marks, form).valid, false);
  assert.deepEqual(form[0], { icon: "  +  ", name: "  tea  ", editing: true });
});

test("check reports the path and the first validation error", () => {
  assert.deepEqual(check(cycle.records, { c1: { kind: "start", date: 7 }, c2: null }),
    fail("c1.date: must be string"));
  assert.deepEqual(check(cycle.records, { c1: { kind: "start" } }),
    fail("c1.date: must have required property 'date'"));
});

test("check preserves the message declared in YAML for the failing field", () => {
  assert.deepEqual(check(project.name, " "), fail("enter a name"));
  const invalid = { "a/b": { name: "", lag: 0, reasons: [], entries: {} } };
  assert.deepEqual(check(journal.records, invalid), fail("a/b.name: enter a journal title"));
});
