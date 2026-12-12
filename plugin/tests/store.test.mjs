import { test } from "node:test";
import assert from "node:assert/strict";
import { computed } from "vue";
import { Store } from "#/shared/lib/store.js";

test("two readers see the same named state after the store updates a field", () => {
  const clock = new Store({ state: { seconds: 60 } });
  const label = computed(() => String(clock.state.seconds));
  const elapsed = computed(() => 60 - clock.state.seconds);
  assert.equal(label.value, "60");
  clock.state.seconds = 59;
  assert.equal(label.value, "59");
  assert.equal(elapsed.value, 1);
});
