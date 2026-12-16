import { ProductMark } from "#/entities/product/model/productMark.js";
import { eq } from "drizzle-orm";
import { product_marks } from "#/shared/db/tables.js";
// Market catalog writes, shopping list rows and purchase history.
import { SupplyList } from "#/pages/supplies/model/supplyList.js";
import { MarketOverview } from "#/widgets/market/model/marketOverview.js";
import { addToMarket } from "#/features/add-to-list/scenario/addItem.js";
import {
  addProduct, buyItem, editProduct, Product, ProductOperations, removeItem, writeShoppingList,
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
    { id: 1, name: "New name", type: "food", date: "2026-10-01" },
    { id: 1, name: "New name", type: "food", date: "2026-10-11" },
    { id: 2, name: "New name", type: "food", date: "2026-10-12" },
  ];
  const stats = new MarketHistory(history).supplyStats("2026-11-01");
  assert.equal(stats.length, 1);
  assert.equal(stats[0].id, 1);
  assert.equal(stats[0].buys, 2);
  assert.equal(stats[0].name, "New name");
});

test("Market refreshes both its catalog and list when a saved database version replaces the current one", async t => {
  const { files, image } = await testDatabase(t);
  assert.equal(overview().empty, true);
  await seedMarket({ products: { 1: { name: "Tea", type: "food" } },
    list: { 1: { item: 1, done: null } } });
  const saved = image();
  await seedMarket({ products: { 1: { name: "Green tea", type: "food" }, 2: { name: "Tea", type: "food" } },
    list: { 2: { item: 2, done: null } } });
  const rows = () => overview().groups.flatMap(g => g.rows.map(r => [r.listId, r.name]));
  assert.deepEqual(rows(), [[1, "Green tea"], [2, "Tea"]]);
  files[DATABASE] = saved;
  await database.refresh();
  assert.deepEqual(rows(), [[1, "Tea"]]);
});

test("Market and Supplies use catalog names; simultaneous additions deduplicate", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const list = { 1: { item: 1, done: "2026-10-01" }, 2: { item: 1, done: "2026-10-11" } };
  const records = { 1: { name: "Renamed", type: "food" } };
  await testDatabase(t);
  await seedMarket({ list, products: records });
  let supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].name, "Renamed");
  assert.equal(supplies.groups[0].rows[0].listed, false);
  await Promise.all([addToMarket("Old name", "food", 1), addToMarket("Old name", "food", 1)]);
  assert.equal(Object.values((await readMarketRows()).list).filter(row => row.item === 1 && row.done === null).length, 1);
  await Promise.all([addToMarket("Soap", "home"), addToMarket("Bread", "food")]);
  assert.deepEqual(Object.keys((await readMarketRows()).products).map(Number), [1, 2, 3]);
  const market = overview();
  const item = market.groups.flatMap(g => g.rows).find(r => r.id === 1);
  assert.equal(item.name, "Renamed");
  assert.equal(await buyItem(item), true);
  assert.deepEqual((await readMarketRows()).list[item.listId], { item: 1, done: "2026-11-11" });
  supplies = suppliesList();
  assert.equal(supplies.groups[0].rows[0].info, "0 of ~21 days");
});

test("Buying a moved row or failing to save a new product leaves the catalog and list intact", async t => {
  const { io, image } = await testDatabase(t);
  const list = { 1: { item: 2, done: null } };
  const products = { 2: { name: "Soap", type: "home" } };
  await seedMarket({ list, products });
  const saved = image();
  assert.equal(await buyItem({ listId: 1, id: 1, name: "Tea" }), false);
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
  assert.deepEqual(products, { 1: { name: "Tea", type: "food" } });
  assert.deepEqual(list, { 1: { item: 1, done: null } });
});

test("editing a catalog item changes both lists and preserves the purchase log", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const list = { 1: {item: 1, done: "2026-10-01"},
    2: {item: 1, done: "2026-10-11"},
    3: {item: 1, done: null} };
  const records = { 1: { name: "Tea", type: "other" } };
  await testDatabase(t);
  await seedMarket({ list, products: records });
  const before = await ProductOperations.find(1);
  assert.equal(await editProduct(1, { name: " Green tea ", type: "food" }, before), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.list, list);
  assert.deepEqual(saved.products[1], { name: "Green tea", type: "food" });
  for (const view of [overview(), suppliesList()]) {
    assert.equal(view.groups[0].rows[0].name, "Green tea");
  }
});

test("editing a market record rejects stale values and only stores marks for food", async t => {
  const { image } = await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Milk", type: "food" } } });
  const before = await ProductOperations.find(1);
  const marked = { ...before, marks: [2] };

  assert.equal(await editProduct(1, marked, before), true);
  assert.deepEqual(await ProductOperations.find(1), marked);
  const stored = image();
  assert.equal(await editProduct(1, { ...before, name: "Stale" }, before), false);
  assert.equal(image(), stored);

  assert.equal(await editProduct(1, { ...marked, type: "other" }, marked), true);
  assert.deepEqual(await ProductOperations.find(1), { name: "Milk", type: "other" });
  assert.equal(await ProductOperations.find(2), null);
});

test("addProduct uses the latest catalog IDs and records only the new product", async t => {
  const list = { 1: { item: 8, done: null }, 2: { item: 10, done: "2026-11-01" } };
  const { files, image } = await testDatabase(t);
  await seedMarket({ products: { 2: { name: "Soap", type: "home" } } });
  const previous = image();
  await seedMarket({ list, products: {
    8: { name: "Pasta", type: "food" }, 10: { name: "Rice", type: "food" },
  } });
  const synced = image();
  files[DATABASE] = previous;
  await database.refresh();
  files[DATABASE] = synced;
  const id = await addProduct({ name: " Tea ", marks: [1] });

  assert.equal(id, 11);
  assert.deepEqual(await ProductOperations.find(id), { name: "Tea", type: "food", marks: [1] });
  assert.deepEqual((await readMarketRows()).list, list);
});

test("removing an open row keeps its catalog record and purchases", async t => {
  const catalog = { 1: { name: "Tea", type: "food" }, 2: { name: "Coffee", type: "food" } };
  const bought = { item: 1, done: "2026-10-01" };
  const other = { item: 2, done: null };
  const initial = { 1: bought, 2: { item: 1, done: null }, 3: other };
  await testDatabase(t);
  await seedMarket({ list: initial, products: catalog });
  const row = { listId: 2, id: 1 };
  assert.equal(await removeItem({ ...row, listId: 1 }), false);
  assert.equal(await removeItem(row), true);
  assert.deepEqual((await readMarketRows()).list, { 1: bought, 3: other });
  assert.equal(await removeItem(row), false);
  assert.equal(await removeItem({ listId: 3, id: 2 }), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.list, { 1: bought });
  assert.deepEqual(saved.products, catalog);
  assert.equal(await addToMarket("Tea", "food", 1), true);
});

test("archived products stay out of the market, supplies and shopping choices", async t => {
  globalThis.window = { moment: () => ({ format: () => "2026-11-11" }) };
  const records = { 1: { name: "Tea", type: "food", deleted: true },
    2: { name: "Coffee", type: "food" } };
  const list = Object.fromEntries([1, 2].flatMap((item, i) =>
    [null, "2026-10-01", "2026-10-10"].map((done, j) => [i * 3 + j + 1, { item, done }])));
  const { image } = await testDatabase(t);
  await seedMarket({ list, products: records });
  for (const view of [overview(), suppliesList()]) {
    assert.deepEqual(view.groups.flatMap(g => g.rows.map(r => r.id)), [2]);
  }
  assert.deepEqual((await readMarketChoices()).map(r => r.id), [2]);
  assert.equal(await ProductOperations.find(1), null);
  const before = image();
  assert.deepEqual(await writeShoppingList([{ item: 1, dish: "Soup", amount: "1 cup" }]),
    { added: 0, joined: 0 });
  assert.equal(image(), before);
  assert.equal(await addToMarket("Tea", "food"), true);
  const saved = await readMarketRows();
  assert.deepEqual(saved.products[3], { name: "Tea", type: "food" });
  assert.equal(Object.values(saved.list).at(-1).item, 3);
});

test("buying the same recipe twice on one day preserves both sets of quantities", async t => {
  const needs = [{ dish: "Soup", amount: "100 g" }];
  await testDatabase(t);
  await seedMarket({ products: { 1: { name: "Salt", type: "food" } },
    list: { 9: { item: 1, done: null, needs } } });
  globalThis.window = { moment: () => ({ format: () => "2024-09-10" }) };
  assert.equal(await buyItem({ listId: 9, id: 1 }), true);
  assert.deepEqual((await readMarketRows()).list["9"], { item: 1, done: "2024-09-10", needs });
  assert.equal(await buyItem({ listId: 9, id: 1 }), false);

  const requests = needs.map(need => ({ item: 1, ...need }));

  assert.deepEqual(await writeShoppingList(requests), { added: 1, joined: 0 });
  assert.equal(await buyItem({ listId: 10, id: 1 }), true);
  assert.deepEqual((await readMarketRows()).list, {
    9: { item: 1, done: "2024-09-10", needs },
    10: { item: 1, done: "2024-09-10", needs },
  });
});

test("recipes append only new quantities to the open row and leave purchases alone", async t => {
  const { image } = await testDatabase(t);
  const tea = { name: "Tea", type: "food" };
  const original = { dish: "Bread", amount: "10 g" };
  const next = { dish: "Soup", amount: "20 g" };
  const purchase = { item: 1, done: "2026-10-01", needs: [original] };
  await seedMarket({ products: { 1: tea }, list: {
    1: purchase, 2: { item: 1, done: null, needs: [original] },
  } });
  await database.write(db => {
    db.run(`CREATE TRIGGER keep_saved_need BEFORE DELETE ON shopping_needs
      BEGIN SELECT RAISE(ABORT, 'A saved quantity was deleted'); END;
      CREATE TRIGGER keep_purchases BEFORE UPDATE ON shopping_list WHEN OLD.purchased_on IS NOT NULL
      BEGIN SELECT RAISE(ABORT, 'The purchase was updated'); END;`);
    return true;
  });

  const requests = [original, next, next].map(need => ({ item: 1, ...need }));

  assert.deepEqual(await writeShoppingList(requests), { added: 0, joined: 1 });
  assert.deepEqual((await readMarketRows()).list, {
    1: purchase, 2: { item: 1, done: null, needs: [original, next] },
  });
  const saved = image();
  assert.deepEqual(await writeShoppingList(requests), { added: 0, joined: 0 });
  assert.equal(image(), saved);
});

test("invalid product fields leave both the catalog and the shopping list intact", async t => {
  const product = { name: "Tea", type: "food", marks: [1] };
  const { image } = await testDatabase(t);
  await seedMarket({ products: { 1: product } });
  const initial = image();
  assert.equal(await addProduct({ name: "Rice", marks: 2 }), null);
  assert.equal(await editProduct(1, { ...product, type: null }, product), false);
  assert.equal(await addToMarket(" ", "food"), false);
  assert.equal(image(), initial);
});


test("retained product marks keep their association IDs after removal and reorder", async t => {
  await testDatabase(t);
  const id = await addProduct({ name: "Tea", marks: [1, 2, 2, 3] });
  const links = () => Product.read(() => ProductMark.select()
    .where(eq(product_marks.product_id, id)).orderBy(product_marks.position).all());
  const [, firstB, secondB, c] = await links();
  const before = await ProductOperations.find(id);

  await editProduct(id, { ...before, marks: [3, 2, 2] }, before);
  assert.deepEqual((await links()).map(row => row.id), [c.id, firstB.id, secondB.id]);
});
