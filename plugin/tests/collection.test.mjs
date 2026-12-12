import { test } from "node:test";
import assert from "node:assert/strict";
import { Collection } from "#/shared/vault/collection.js";
import { setApp } from "#/shared/host/index.js";

const P = "Data/x.json";

// a vault in memory: path → text
const vault = (files = {}) => {
  setApp({ vault: {
    getFileByPath: p => p in files ? { path: p } : null,
    getFolderByPath: () => ({}),
    process: async (f, fn) => { files[f.path] = fn(files[f.path]); },
    create: async (p, text) => { files[p] = text; },
    createFolder: async () => {},
  } });
  return files;
};

test("add: ids from the file, two in a row; a missing file is made", async () => {
  const files = vault({});
  const c = new Collection(P);

  assert.equal(await c.add({ n: 1 }, "p"), "p1");
  assert.equal(await c.add({ n: 2 }, "p"), "p2");
  assert.equal(files[P], JSON.stringify({ p1: { n: 1 }, p2: { n: 2 } }, null, 2));
});

test("update: merges via fn; a missing id or null writes nothing and is false", async () => {
  const files = vault({ [P]: JSON.stringify({ p1: { a: 1 } }, null, 2) });
  const c = new Collection(P);

  assert.equal(await c.update("p1", r => ({ ...r, b: 2 })), true);
  assert.deepEqual(JSON.parse(files[P]), { p1: { a: 1, b: 2 } });

  let called = false;

  assert.equal(await c.update("p9", r => { called = true; return r; }), false);
  assert.equal(called, false);

  const before = files[P];

  assert.equal(await c.update("p1", () => null), false);
  assert.equal(files[P], before);

  const empty = vault({});

  assert.equal(await new Collection(P).update("p1", r => r), false);
  assert.ok(!(P in empty));
});

test("a file that isn't JSON: update rejects, the file is untouched", async () => {
  const files = vault({ [P]: "{ half" });

  await assert.rejects(new Collection(P).update("p1", r => r));
  assert.equal(files[P], "{ half");
});

test("edit: true when written, false on null", async () => {
  vault({ [P]: "{}" });
  const c = new Collection(P);

  assert.equal(await c.edit(all => ({ ...all, a: {} })), true);
  assert.equal(await c.edit(() => null), false);
});

test("queued removal checks the latest value and keeps other IDs", async () => {
  const files = vault({ [P]: '{"p1":{"version":1},"p2":{"version":1}}' });
  const records = new Collection(P);
  const update = records.update("p1", () => ({ version: 2 }));
  const staleRemoval = records.remove("p1", record => record.version === 1);

  assert.deepEqual(await Promise.all([update, staleRemoval]), [true, false]);
  assert.equal(await records.remove("p1", record => record.version === 2), true);
  assert.deepEqual(JSON.parse(files[P]), { p2: { version: 1 } });
});
