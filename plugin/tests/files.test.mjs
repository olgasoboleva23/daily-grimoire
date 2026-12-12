import { test } from "node:test";
import assert from "node:assert/strict";
import { edit, serial } from "#/shared/vault/index.js";
import { vault } from "./stubs/vault.mjs";

test("edit on a missing note does nothing", async () => {
  const { files } = vault();
  await edit("nope.md", () => "x");
  assert.deepEqual(files, {});
});

test("serial runs one job at a time, a failed one doesn't stop the next", async () => {
  const queue = serial(), seen = [];
  const job = (n, ms, fail) => () => new Promise((ok, no) =>
    setTimeout(() => (seen.push(n), fail ? no(new Error("x")) : ok(n)), ms));
  const runs = [queue(job(1, 10)), queue(job(2, 0, true)), queue(job(3, 0))];
  assert.deepEqual(await Promise.allSettled(runs).then(r => r.map(x => x.status)),
    ["fulfilled", "rejected", "fulfilled"]);
  assert.deepEqual(seen, [1, 2, 3]);
});
