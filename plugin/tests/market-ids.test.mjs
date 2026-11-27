// Market catalog writes, shopping list rows and purchase history.
import { SupplyList } from "#/pages/supplies/model/supplyList.js";
import { MarketOverview } from "#/widgets/market/model/marketOverview.js";
import { vaultSync } from "#/shared/vault/index.js";
import { fixture, settle } from "./stubs/vault-events.mjs";
import { addToMarket } from "#/features/add-to-list/scenario/addItem.js";
import {
  addProduct, buyItem, editProduct, readMarketItem, removeItem,
} from "#/entities/product/index.js";
import { MarketHistory } from "#/entities/product/model/marketHistory.js";
import { readMarketChoices } from "#/features/add-to-list/lib/market.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";
import { vault } from "./stubs/vault.mjs";
import { currentMarket, loadMarketFiles } from "./stubs/market.mjs";

const note = MARKET_LIST;
const overview = () => new MarketOverview(currentMarket(), "2026-11-11");
const suppliesList = () => new SupplyList(currentMarket(), "2026-11-11");

test("Market ids retain purchases after renaming and separate same-named records", () => {
  const history = [
    { id: "m1", name: "New name", type: "food", date: "2026-10-01" },
    { id: "m1", name: "New name", type: "food", date: "2026-10-11" },
    { id: "m2", name: "New name", type: "food", date: "2026-10-12" },
  ];
  const stats = new MarketHistory(history).supplyStats("2026-11-01");
  assert.equal(stats.length, 1);
  assert.equal(stats[0].id, "m1");
  assert.equal(stats[0].buys, 2);
  assert.equal(stats[0].name, "New name");
});

test("Market follows both files and shows the create prompt only while the list is missing", async t => {
  const files = {};
  const { plugin, fire } = fixture(files);
  t.after(() => plugin.unload());
  vaultSync.start(plugin);
  await settle();
  assert.equal(currentMarket().missing, true);

  async function change(path, records) {
    files[path] = JSON.stringify(records);
    fire("modify", path);
    await settle();
  }
  await change(MARKET_LIST, {});
  assert.equal(currentMarket().missing, false);
  assert.equal(overview().empty, true);
  await change(MARKET_RECORDS, { m1: { name: "Tea" } });
  await change(MARKET_LIST, { l1: { item: "m1", done: null } });
  assert.equal(overview().groups[0].rows[0].name, "Tea");
  await change(MARKET_RECORDS, { m1: { name: "Green tea" } });
  assert.equal(overview().groups[0].rows[0].name, "Green tea");
  const errors = t.mock.method(console, "error", () => {});
  await change(MARKET_RECORDS, { m1: "broken" });
  assert.equal(overview().groups[0].rows[0].name, "Green tea");
  assert.equal(errors.mock.callCount(), 1);
  fire("delete", MARKET_LIST);
  await settle();
  assert.equal(currentMarket().missing, true);
});

test("Market and Supplies use catalog names; simultaneous additions deduplicate", async () => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const log = JSON.stringify({ l1: {item: "m1", done: "2026-10-01"},
    l2: {item: "m1", done: "2026-10-11"} });
  const records = { m1: { name: "Renamed", type: "food" } };
  const { files } = vault({ [note]: log, [MARKET_RECORDS]: JSON.stringify(records) });
  loadMarketFiles(files);
  let supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].name, "Renamed");
  assert.equal(supplies.groups[0].rows[0].listed, false);
  await Promise.all([addToMarket("Old name", "food", "m1"), addToMarket("Old name", "food", "m1")]);
  assert.equal(Object.values(JSON.parse(files[note])).filter(row => row.item === "m1" && row.done === null).length, 1);
  await Promise.all([addToMarket("Soap", "home"), addToMarket("Bread", "food")]);
  const catalog = JSON.parse(files[MARKET_RECORDS]);
  assert.deepEqual(Object.keys(catalog), ["m1", "m2", "m3"]);
  loadMarketFiles(files);
  const market = overview();
  const item = market.groups.flatMap(g => g.rows).find(r => r.id === "m1");
  assert.equal(item.name, "Renamed");
  assert.equal(await buyItem(item), true);
  assert.deepEqual(JSON.parse(files[note])[item.listId], { item: "m1", done: "2026-11-11" });
  loadMarketFiles(files);
  supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].info, "0 of ~21 days");
});

test("Buying a moved row or adding to a corrupt catalog leaves the files intact", async () => {
  const { files } = vault({ [note]: JSON.stringify({ l1: {item: "m2", done: null} }), [MARKET_RECORDS]: "broken" });
  assert.equal(await buyItem({ listId: "l1", id: "m1", name: "Tea" }), false);
  await assert.rejects(() => addToMarket("Tea", "food"), SyntaxError);
  assert.equal(files[MARKET_RECORDS], "broken");
  assert.deepEqual(JSON.parse(files[note]), { l1: {item: "m2", done: null} });
});

test("A new vault's first market item starts the catalog", async () => {
  const { files } = vault({});
  await addToMarket("Tea", "food");
  assert.deepEqual(JSON.parse(files[MARKET_RECORDS]), { m1: { name: "Tea", type: "food" } });
  assert.deepEqual(JSON.parse(files[note]), { l1: {item: "m1", done: null} });
});

test("editing a catalog item changes both lists and preserves the purchase log", async () => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const log = JSON.stringify({ l1: {item: "m1", done: "2026-10-01"},
    l2: {item: "m1", done: "2026-10-11"},
    l3: {item: "m1", done: null} });
  const records = { m1: { name: "Tea", type: "other" } };
  const { files } = vault({ [note]: log, [MARKET_RECORDS]: JSON.stringify(records) });
  const before = await readMarketItem("m1");
  assert.equal(await editProduct("m1", { name: " Green tea ", type: "food" }, before), true);
  assert.equal(files[note], log);
  assert.deepEqual(JSON.parse(files[MARKET_RECORDS]).m1, { name: "Green tea", type: "food" });
  loadMarketFiles(files);
  for (const view of [overview(), suppliesList()]) {
    assert.equal(view.groups[0].rows[0].name, "Green tea");
  }
});

test("editing a market record rejects stale values and only stores marks for food", async () => {
  const { files } = vault({
    [MARKET_RECORDS]: JSON.stringify({ m1: { name: "Milk", type: "food" } }),
  });
  const before = await readMarketItem("m1");
  const marked = { ...before, marks: ["m2"] };

  assert.equal(await editProduct("m1", marked, before), true);
  assert.deepEqual(await readMarketItem("m1"), marked);
  const stored = files[MARKET_RECORDS];
  assert.equal(await editProduct("m1", { ...before, name: "Stale" }, before), false);
  assert.equal(files[MARKET_RECORDS], stored);

  assert.equal(await editProduct("m1", { ...marked, type: "other" }, marked), true);
  assert.deepEqual(await readMarketItem("m1"), { name: "Milk", type: "other" });
  assert.equal(await readMarketItem("m2"), null);
});

test("addProduct allocates past open shopping IDs and records only the new product", async () => {
  const log = JSON.stringify({ l1: {item: "m8", done: null} });
  const { files } = vault({
    [note]: log, [MARKET_RECORDS]: JSON.stringify({ m2: { name: "Soap", type: "home" } }),
  });
  const id = await addProduct({ name: " Tea ", marks: ["m1"] });

  assert.equal(id, "m9");
  assert.deepEqual(await readMarketItem(id), { name: "Tea", type: "food", marks: ["m1"] });
  assert.equal(files[note], log);
});

test("removing an open row keeps other bytes, its catalog record and purchases", async () => {
  const catalog = '{"m1":{"name":"Tea","type":"food"}}';
  const bought = { item: "m1", done: "2026-10-01" };
  const other = { item: "m2", done: null };
  const initial = { l1: bought, l2: { item: "m1", done: null }, l3: other };
  const { files } = vault({ [note]: JSON.stringify(initial), [MARKET_RECORDS]: catalog });
  const row = { listId: "l2", id: "m1" };
  assert.equal(await removeItem({ ...row, listId: "l1" }), false);
  assert.equal(await removeItem(row), true);
  assert.deepEqual(JSON.parse(files[note]), { l1: bought, l3: other });
  assert.equal(await removeItem(row), false);
  assert.equal(await removeItem({ listId: "l3", id: "m2" }), true);
  assert.deepEqual(JSON.parse(files[note]), { l1: bought });
  assert.equal(files[MARKET_RECORDS], catalog);
  assert.equal(await addToMarket("Tea", "food", "m1"), true);
});

test("archived products stay out of the market, supplies and shopping choices", async () => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const records = { m1: { name: "Tea", type: "food", deleted: true },
    m2: { name: "Coffee", type: "food" } };
  const log = JSON.stringify(Object.fromEntries(["m1", "m2"].flatMap((item, i) =>
    [null, "2026-10-01", "2026-10-10"].map((done, j) => ["l" + (i * 3 + j + 1), { item, done }]))));
  const { files } = vault({ [note]: log, [MARKET_RECORDS]: JSON.stringify(records) });
  loadMarketFiles(files);
  for (const view of [overview(), suppliesList()]) {
    assert.deepEqual(view.groups.flatMap(g => g.rows.map(r => r.id)), ["m2"]);
  }
  assert.deepEqual((await readMarketChoices()).map(r => r.id), ["m2"]);
  assert.equal(await readMarketItem("m1"), null);
  assert.equal(await addToMarket("Tea", "food"), true);
  assert.deepEqual(JSON.parse(files[MARKET_RECORDS]).m3, { name: "Tea", type: "food" });
  assert.equal(Object.values(JSON.parse(files[note])).at(-1).item, "m3");
});

test("a list entry keeps its identity after other rows move and preserves recipe quantities on purchase", async () => {
  const { MARKET_LIST } = await import("#/shared/config/index.js");
  const needs = [{ dish: "Soup", amount: "100 g" }];
  const { files } = vault({ [MARKET_LIST]: JSON.stringify({ l9: { item: "m1", done: null, needs } }) });
  globalThis.window = { moment: () => ({ format: () => "2024-09-10" }) };
  assert.equal(await buyItem({ listId: "l9", id: "m1" }), true);
  assert.deepEqual(JSON.parse(files[MARKET_LIST]).l9, { item: "m1", done: "2024-09-10", needs });
  assert.equal(await buyItem({ listId: "l9", id: "m1" }), false);
});

test("invalid product fields leave both the catalog and the shopping list intact", async () => {
  const product = { name: "Tea", type: "food", marks: ["m1"] };
  const initial = { [MARKET_RECORDS]: JSON.stringify({ m1: product }), [MARKET_LIST]: "{}" };
  const { files } = vault({ ...initial });
  assert.equal(await addProduct({ name: "Rice", marks: "m2" }), null);
  assert.equal(await editProduct("m1", { ...product, type: null }, product), false);
  assert.equal(await addToMarket(" ", "food"), false);
  assert.deepEqual(files, initial);
});
