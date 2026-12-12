// A change checks and edits the same stored record, including when the store snapshot is stale.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { ok, fail } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { Collection } from "#/shared/vault/collection.js";
import { vault } from "./stubs/vault.mjs";

const path = "examples.json";

test("change saves the checked value on the fresh record and preserves other records", async () => {
  const records = { a: { count: 5, label: "example" }, b: { count: 1 } };
  const { files } = vault({ [path]: JSON.stringify({ a: { count: 2 } }) });
  const repository = new Collection(path);
  assert.equal((await repository.get("a")).count, 2);
  files[path] = JSON.stringify(records);

  const { change } = new RecordOperations(repository);
  const check = record => ok(record.count + 1);
  const edit = (record, count) => ({ ...record, count });

  assert.equal(await change("a", check, edit), true);
  assert.deepEqual(JSON.parse(files[path]), { a: { count: 6, label: "example" }, b: records.b });
});

test("invalid input shows the contract problem and preserves the file", async () => {
  const original = '{"a": {"count": 5}}';
  const { files } = vault({ [path]: original });
  const operations = new RecordOperations(new Collection(path));

  assert.equal(await operations.change("a", () => fail("choose a count"), assert.fail), false);
  assert.equal(Notice.last, "✦ choose a count");
  assert.equal(files[path], original);
});

test("change reports a missing record and leaves the collection intact", async () => {
  const { files } = vault({ [path]: "{}" });
  const operations = new RecordOperations(new Collection(path));

  assert.equal(await operations.change("gone", assert.fail, assert.fail), false);
  assert.equal(Notice.last, "✦ that record is gone");
  assert.equal(files[path], "{}");
});

test("prepared edits recheck the editor fields and preserve other changes made during preparation", async () => {
  const before = { name: "First", visits: 0 };
  const { files } = vault({ [path]: JSON.stringify({ a: before }) });
  const repository = new Collection(path);
  const operations = new RecordOperations(repository, record => record.name);

  const save = name => operations.change("a", () => ok("Next"),
    (current, value, suffix) => ({ ...current, name: value + suffix }), {
      before,
      prepare: async () => {
        await repository.update("a", current => ({ ...current, name, visits: current.visits + 1 }));
        return "!";
      },
    });

  assert.equal(await save("Other editor"), false);
  assert.equal(Notice.last, "✦ that record changed");
  assert.deepEqual(JSON.parse(files[path]).a, { name: "Other editor", visits: 1 });
  await repository.update("a", current => ({ ...current, name: "First" }));
  assert.equal(await save("First"), true);
  assert.deepEqual(JSON.parse(files[path]).a, { name: "Next!", visits: 2 });
});
