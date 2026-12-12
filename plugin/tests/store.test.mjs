import { test } from "node:test";
import assert from "node:assert/strict";
import { computed } from "vue";
import { Store } from "#/shared/lib/store.js";
import { Collection } from "#/shared/vault/collection.js";

test("two readers see the same named state after the store updates a field", () => {
  const clock = new Store({ state: { seconds: 60 } });
  const label = computed(() => String(clock.state.seconds));
  const elapsed = computed(() => 60 - clock.state.seconds);
  assert.equal(label.value, "60");
  clock.state.seconds = 59;
  assert.equal(label.value, "59");
  assert.equal(elapsed.value, 1);
});

test("a collection preserves record keys and fields and distinguishes empty and missing files", () => {
  const repository = new Collection("values.json");
  const records = { b: { amount: 3, comment: "keep stored fields" }, a: {} };
  assert.deepEqual(repository.recordsFrom(records), records);
  assert.deepEqual(repository.recordsFrom({}), {});
  assert.equal(repository.recordsFrom(null), null);
  for (const invalid of [[], "bad", { a: 3 }]) {
    assert.throws(() => repository.recordsFrom(invalid));
  }
});
