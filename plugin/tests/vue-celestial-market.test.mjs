import "./stubs/dom.mjs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";
import { loadMarketFiles } from "./stubs/market.mjs";
import { useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { nextTick } from "vue";
import { Notice } from "obsidian";

const productCatalogStore = useProductCatalogStore();
const shoppingListStore = useShoppingListStore();

let mount, MarketCard, Search, testWindows;
const today = "2026-11-05";
const NOTE = JSON.stringify({ l1: { item: "m1", done: null }, l2: { item: "m2", done: null } });
const PRODUCTS = JSON.stringify({
  m1: { name: "green tea", type: "food" }, m2: { name: "rice", type: "food" },
});
before(async () => {
  window.moment = () => ({ format: () => today });
  ({ mount } = await import("@vue/test-utils"));
  ({ MarketCard } = await import("#/widgets/market/index.js"));
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
beforeEach(() => loadMarketFiles({ [MARKET_LIST]: NOTE, [MARKET_RECORDS]: PRODUCTS }));
const mountMarket = () => mount(MarketCard, { props: { today } });

test("Celestial Market draws the current list, catalog names and purchases due today", async () => {
  const card = mountMarket();
  for (const s of ["🌿 Harvest", "green tea", "rice", "2 items left"]) assert.ok(card.text().includes(s));


  productCatalogStore.products = { ...productCatalogStore.products, m3: { name: "salt", type: "food" } };
  shoppingListStore.entries = { ...shoppingListStore.entries, l3: { item: "m3", done: "2026-10-10" },
    l4: { item: "m3", done: "2026-10-20" }, l5: { item: "m3", done: "2026-10-30" } };
  await nextTick();
  assert.equal(card.find(".ui-market__soon").exists(), false);
  await card.setProps({ today: "2026-11-08" });
  assert.match(card.text(), /running low soon: salt/);
  productCatalogStore.products = { ...productCatalogStore.products, m1: { name: "black tea", type: "food" } };
  await nextTick();
  assert.match(card.text(), /black tea/);
  assert.ok(card.emitted("drawn").length);
  card.unmount();
});

test("✓ sparkles the row at once and writes it as bought after the sparkle, once", async () => {
  const { files } = vault({ [MARKET_LIST]: NOTE });
  const w = mountMarket();
  const tea = w.findAll(".ui-market__item")[0];
  await tea.find('[aria-label="bought"]').trigger("click");
  await tea.find('[aria-label="bought"]').trigger("click");
  assert.ok(tea.classes().includes("ui-market__item--bought"));
  assert.equal(files[MARKET_LIST], NOTE);
  await new Promise(r => setTimeout(r, 700));
  assert.deepEqual(JSON.parse(files[MARKET_LIST]), { l1: { item: "m1", done: "2026-11-05" }, l2: { item: "m2", done: null } });
});

test("Celestial Market shows which file to create until the shopping list exists", async () => {
  shoppingListStore.entries = null;
  const card = mountMarket();
  assert.equal(card.get(".ui-empty").text(), `✦ Create ${MARKET_LIST}`);
  shoppingListStore.entries = {};
  await nextTick();
  assert.match(card.text(), /Merchant inventory cleared/);
  card.unmount();
});

test("a bought item back on the list can be bought again; a line that changed meanwhile lets go of the row", async () => {
  const { files } = vault({ [MARKET_LIST]: NOTE });
  const w = mountMarket();
  await w.findAll(".ui-market__item")[0].find('[aria-label="bought"]').trigger("click");
  await new Promise(r => setTimeout(r, 700));
  loadMarketFiles(files);
  await nextTick();
  files[MARKET_LIST] = NOTE;
  loadMarketFiles(files);
  await nextTick();
  const tea = () => w.findAll(".ui-market__item")[0];
  assert.ok(!tea().classes().includes("ui-market__item--bought"));
  files[MARKET_LIST] = NOTE.replace("m1", "m3");   // the line changed meanwhile: nothing written
  await tea().find('[aria-label="bought"]').trigger("click");
  await new Promise(r => setTimeout(r, 700)); await nextTick();
  assert.deepEqual(JSON.parse(files[MARKET_LIST]).l1, { item: "m3", done: null });
  assert.match(String(Notice.last), /changed meanwhile/);
  assert.ok(!tea().classes().includes("ui-market__item--bought"));   // free again
});

test("🗑: a tapped name shows it; armed by the first click, the second takes the line off unbought",
  async () => {
    const { files } = vault({ [MARKET_LIST]: NOTE });
    const w = mountMarket();
    const tea = () => w.findAll(".ui-market__item")[0];

    await tea().find(".ui-market__text").trigger("click");
    assert.ok(tea().classes().includes("ui-market__item--open"));
    await tea().find(".ui-market__del").trigger("click");
    assert.ok(tea().find(".ui-market__del").classes().includes("ui-del--armed"));
    assert.equal(tea().find(".ui-market__del").text(), "✓?");
    assert.equal(files[MARKET_LIST], NOTE);
    await tea().find(".ui-market__del").trigger("click");
    await new Promise(r => setTimeout(r)); await nextTick();
    assert.deepEqual(JSON.parse(files[MARKET_LIST]), { l2: { item: "m2", done: null } });
  });

test("a row's amounts: one shows after the name, several a ⚖ count; a tap on the name lists them",
  async () => {
    shoppingListStore.entries = {
      l1: { item: "chicken thigh", done: null, needs: [
        { dish: "Pilaf", amount: "900 g" }, { dish: "Soup", amount: "400 g" }] },
      l2: { item: "rice", done: null, needs: [{ dish: "Pilaf", amount: "2 cups" }] },
      l3: { item: "salt", done: null, needs: [{ dish: "Soup", amount: "" }] },
      l4: { item: "tea", done: null },
    };
    const w = mountMarket();
    const items = w.findAll(".ui-market__item");
    const need = i => items[i].find(".ui-market__need");

    assert.equal(need(0).text(), "⚖2");
    assert.equal(need(1).text(), "2 cups");
    assert.equal(need(2).exists(), false);
    assert.equal(need(3).exists(), false);
    assert.equal(items[0].find(".ui-market__needs").exists(), false);
    await items[0].find(".ui-market__text").trigger("click");
    assert.deepEqual(w.findAll(".ui-market__item")[0].findAll(".ui-market__needs li")
      .map(l => l.text()), ["Pilaf — 900 g", "Soup — 400 g"]);
    await items[2].find(".ui-market__text").trigger("click");
    assert.deepEqual(w.findAll(".ui-market__item")[2].findAll(".ui-market__needs li")
      .map(l => l.text()), ["Soup"]);
  });

test("✎ opens the item's Edit item window; ＋ the search of items, a new one its Category",
  async t => {
    const windows = testWindows();
    const { files } = vault({ [MARKET_RECORDS]: JSON.stringify({ m1: { name: "green tea",
      type: "food" } }), [MARKET_LIST]: NOTE });

    try {
      const w = mountMarket();
      t.after(() => w.unmount());

      await w.findAll(".ui-market__item")[0].find('[aria-label="edit item"]').trigger("click");
      const edit = await windows.next();

      assert.equal(edit.title, "Edit item");
      assert.equal(edit.props.id, "m1");
      await edit.close();

      t.mock.method(Search, "pickGrouped", async (_app, _title, find) => find("Kite").at(-1));
      await w.get('.ui-card__title-inner + [aria-label="add item"]').trigger("click");
      const category = await windows.next();

      assert.equal(category.title, "✦ Kite");
      await category.wrapper.findAll(".ui-field-choice")[0].trigger("click");
      await category.submit();
      assert.equal(JSON.parse(files[MARKET_RECORDS]).m3.name, "Kite");
    } finally { windows.restore(); }
  });
