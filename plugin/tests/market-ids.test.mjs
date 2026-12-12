// Market catalog writes, shopping list rows and purchase history.
import { SupplyList } from "#/pages/supplies/model/supplyList.js";
import { MarketOverview } from "#/widgets/market/model/marketOverview.js";
import { addToMarket } from "#/features/add-to-list/scenario/addItem.js";
import {
  addProduct, buyItem, editProduct, readMarketItem, removeItem, writeShoppingList,
} from "#/entities/product/index.js";
import { MarketHistory } from "#/entities/product/model/marketHistory.js";
import { readMarketChoices } from "#/features/add-to-list/lib/market.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DATABASE } from "#/shared/config/index.js";
import { database } from "#/shared/db/connection.js";
import { testDatabase, seedMarket, readMarketRows } from "./stubs/database.mjs";
import { currentMarket } from "./stubs/market.mjs";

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

test("Market refreshes both its catalog and list when a saved database version replaces the current one", async t => {
  const { files, image } = await testDatabase(t);
  assert.equal(overview().empty, true);
  await seedMarket({ products: { m1: { name: "Tea", type: "food" } },
    list: { 1: { item: "m1", done: null } } });
  const saved = image();
  await seedMarket({ products: { m1: { name: "Green tea", type: "food" } },
    list: { 2: { item: "m1", done: null } } });
  const rows = () => overview().groups.flatMap(g => g.rows.map(r => [r.listId, r.name]));
  assert.deepEqual(rows(), [["1", "Green tea"], ["2", "Green tea"]]);
  files[DATABASE] = saved;
  await database.refresh();
  assert.deepEqual(rows(), [["1", "Tea"]]);
});

test("Market and Supplies use catalog names; simultaneous additions deduplicate", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const list = { 1: { item: "m1", done: "2026-10-01" }, 2: { item: "m1", done: "2026-10-11" } };
  const records = { m1: { name: "Renamed", type: "food" } };
  await testDatabase(t);
  await seedMarket({ list, products: records });
  let supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].name, "Renamed");
  assert.equal(supplies.groups[0].rows[0].listed, false);
  await Promise.all([addToMarket("Old name", "food", "m1"), addToMarket("Old name", "food", "m1")]);
  assert.equal(Object.values((await readMarketRows()).list).filter(row => row.item === "m1" && row.done === null).length, 1);
  await Promise.all([addToMarket("Soap", "home"), addToMarket("Bread", "food")]);
  assert.deepEqual(Object.keys((await readMarketRows()).products), ["m1", "m2", "m3"]);
  const market = overview();
  const item = market.groups.flatMap(g => g.rows).find(r => r.id === "m1");
  assert.equal(item.name, "Renamed");
  assert.equal(await buyItem(item), true);
  assert.deepEqual((await readMarketRows()).list[item.listId], { item: "m1", done: "2026-11-11" });
  supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].info, "0 of ~21 days");
});

test("Buying a moved row or failing to save a new product leaves the catalog and list intact", async t => {
  const { io, image } = await testDatabase(t);
  const list = { 1: { item: "m2", done: null } };
  const products = { m2: { name: "Soap", type: "home" } };
  await seedMarket({ list, products });
  const saved = image();
  assert.equal(await buyItem({ listId: "1", id: "m1", name: "Tea" }), false);
  io.failing = 1;
  await assert.rejects(() => addToMarket("Tea", "food"), /disk/);
  assert.equal(image(), saved);
  assert.deepEqual(await readMarketRows(), { list, products, dishes: {} });
  assert.equal(await addToMarket("Tea", "food"), true);
});

test("A new vault's first market item starts the catalog", async t => {
  await testDatabase(t);
  await addToMarket("Tea", "food");
  const { products, list } = await readMarketRows();
  assert.deepEqual(products, { m1: { name: "Tea", type: "food" } });
  assert.deepEqual(list, { 1: { item: "m1", done: null } });
});

test("editing a catalog item changes both lists and preserves the purchase log", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const list = { 1: {item: "m1", done: "2026-10-01"},
    2: {item: "m1", done: "2026-10-11"},
    3: {item: "m1", done: null} };
  const records = { m1: { name: "Tea", type: "other" } };
  await testDatabase(t);
  await seedMarket({ list, products: records });
  const before = await readMarketItem("m1");
  assert.equal(await editProduct("m1", { name: " Green tea ", type: "food" }, before), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.list, list);
  assert.deepEqual(saved.products.m1, { name: "Green tea", type: "food" });
  for (const view of [overview(), suppliesList()]) {
    assert.equal(view.groups[0].rows[0].name, "Green tea");
  }
});

test("editing a market record rejects stale values and only stores marks for food", async t => {
  const { image } = await testDatabase(t);
  await seedMarket({ products: { m1: { name: "Milk", type: "food" } } });
  const before = await readMarketItem("m1");
  const marked = { ...before, marks: ["m2"] };

  assert.equal(await editProduct("m1", marked, before), true);
  assert.deepEqual(await readMarketItem("m1"), marked);
  const stored = image();
  assert.equal(await editProduct("m1", { ...before, name: "Stale" }, before), false);
  assert.equal(image(), stored);

  assert.equal(await editProduct("m1", { ...marked, type: "other" }, marked), true);
  assert.deepEqual(await readMarketItem("m1"), { name: "Milk", type: "other" });
  assert.equal(await readMarketItem("m2"), null);
});

test("addProduct uses the latest catalog IDs and records only the new product", async t => {
  const list = { 1: { item: "m8", done: null }, 2: { item: "m10", done: "2026-11-01" } };
  const { files, image } = await testDatabase(t);
  await seedMarket({ products: { m2: { name: "Soap", type: "home" } } });
  const previous = image();
  await seedMarket({ list, products: {
    m8: { name: "Pasta", type: "food" }, m10: { name: "Rice", type: "food" },
  } });
  const synced = image();
  files[DATABASE] = previous;
  await database.refresh();
  files[DATABASE] = synced;
  const id = await addProduct({ name: " Tea ", marks: ["m1"] });

  assert.equal(id, "m11");
  assert.deepEqual(await readMarketItem(id), { name: "Tea", type: "food", marks: ["m1"] });
  assert.deepEqual((await readMarketRows()).list, list);
});

test("removing an open row keeps its catalog record and purchases", async t => {
  const catalog = { m1: { name: "Tea", type: "food" }, m2: { name: "Coffee", type: "food" } };
  const bought = { item: "m1", done: "2026-10-01" };
  const other = { item: "m2", done: null };
  const initial = { 1: bought, 2: { item: "m1", done: null }, 3: other };
  await testDatabase(t);
  await seedMarket({ list: initial, products: catalog });
  const row = { listId: "2", id: "m1" };
  assert.equal(await removeItem({ ...row, listId: "1" }), false);
  assert.equal(await removeItem(row), true);
  assert.deepEqual((await readMarketRows()).list, { 1: bought, 3: other });
  assert.equal(await removeItem(row), false);
  assert.equal(await removeItem({ listId: "3", id: "m2" }), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.list, { 1: bought });
  assert.deepEqual(saved.products, catalog);
  assert.equal(await addToMarket("Tea", "food", "m1"), true);
});

test("archived products stay out of the market, supplies and shopping choices", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const records = { m1: { name: "Tea", type: "food", deleted: true },
    m2: { name: "Coffee", type: "food" } };
  const list = Object.fromEntries(["m1", "m2"].flatMap((item, i) =>
    [null, "2026-10-01", "2026-10-10"].map((done, j) => [i * 3 + j + 1, { item, done }])));
  const { image } = await testDatabase(t);
  await seedMarket({ list, products: records });
  for (const view of [overview(), suppliesList()]) {
    assert.deepEqual(view.groups.flatMap(g => g.rows.map(r => r.id)), ["m2"]);
  }
  assert.deepEqual((await readMarketChoices()).map(r => r.id), ["m2"]);
  assert.equal(await readMarketItem("m1"), null);
  const before = image();
  assert.deepEqual(await writeShoppingList([{ item: "m1", dish: "Soup", amount: "1 cup" }]),
    { added: 0, joined: 0 });
  assert.equal(image(), before);
  assert.equal(await addToMarket("Tea", "food"), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.products.m3, { name: "Tea", type: "food" });
  assert.equal(Object.values(saved.list).at(-1).item, "m3");
});

test("buying the same recipe twice on one day preserves both sets of quantities", async t => {
  const needs = [{ dish: "Soup", amount: "100 g" }];
  await testDatabase(t);
  await seedMarket({ products: { m1: { name: "Salt", type: "food" } },
    list: { 9: { item: "m1", done: null, needs } } });
  globalThis.window = { moment: () => ({ format: () => "2024-09-10" }) };
  assert.equal(await buyItem({ listId: "9", id: "m1" }), true);
  assert.deepEqual((await readMarketRows()).list["9"], { item: "m1", done: "2024-09-10", needs });
  assert.equal(await buyItem({ listId: "9", id: "m1" }), false);

  const requests = needs.map(need => ({ item: "m1", ...need }));

  assert.deepEqual(await writeShoppingList(requests), { added: 1, joined: 0 });
  assert.equal(await buyItem({ listId: "10", id: "m1" }), true);
  assert.deepEqual((await readMarketRows()).list, {
    9: { item: "m1", done: "2024-09-10", needs },
    10: { item: "m1", done: "2024-09-10", needs },
  });
});

test("recipes append only new quantities to the open row and leave purchases alone", async t => {
  const { image } = await testDatabase(t);
  const tea = { name: "Tea", type: "food" };
  const original = { dish: "Bread", amount: "10 g" };
  const next = { dish: "Soup", amount: "20 g" };
  const purchase = { item: "m1", done: "2026-10-01", needs: [original] };
  await seedMarket({ products: { m1: tea }, list: {
    1: purchase, 2: { item: "m1", done: null, needs: [original] },
  } });
  await database.write(db => {
    db.run(`CREATE TRIGGER keep_saved_need BEFORE DELETE ON shopping_needs
      BEGIN SELECT RAISE(ABORT, 'A saved quantity was deleted'); END;
      CREATE TRIGGER keep_purchases BEFORE UPDATE ON shopping_list WHEN OLD.purchased_on IS NOT NULL
      BEGIN SELECT RAISE(ABORT, 'The purchase was updated'); END;`);
    return true;
  });

  const requests = [original, next, next].map(need => ({ item: "m1", ...need }));

  assert.deepEqual(await writeShoppingList(requests), { added: 0, joined: 1 });
  assert.deepEqual((await readMarketRows()).list, {
    1: purchase, 2: { item: "m1", done: null, needs: [original, next] },
  });
  const saved = image();
  assert.deepEqual(await writeShoppingList(requests), { added: 0, joined: 0 });
  assert.equal(image(), saved);
});

test("invalid product fields leave both the catalog and the shopping list intact", async t => {
  const product = { name: "Tea", type: "food", marks: ["m1"] };
  const { image } = await testDatabase(t);
  await seedMarket({ products: { m1: product } });
  const initial = image();
  assert.equal(await addProduct({ name: "Rice", marks: "m2" }), null);
  assert.equal(await editProduct("m1", { ...product, type: null }, product), false);
  assert.equal(await addToMarket(" ", "food"), false);
  assert.equal(image(), initial);
});
