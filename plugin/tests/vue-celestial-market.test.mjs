import "./stubs/dom.mjs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DATABASE } from "#/shared/config/index.js";
import { database } from "#/shared/db/connection.js";
import { testDatabase, seedMarket, readMarketRows } from "./stubs/database.mjs";
import { useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { nextTick } from "vue";
import { Notice } from "obsidian";

const productCatalogStore = useProductCatalogStore();
const shoppingListStore = useShoppingListStore();

let mount, MarketCard, Search, testWindows;
const today = "2026-11-05";
const LIST = { 1: { item: 1, done: null }, 2: { item: 2, done: null } };
const PRODUCTS = {
  1: { name: "green tea", type: "food" }, 2: { name: "rice", type: "food" },
};
let fixture;
before(async () => {
  window.moment = () => ({ format: () => today });
  ({ mount } = await import("@vue/test-utils"));
  ({ MarketCard } = await import("#/widgets/market/index.js"));
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
beforeEach(async t => {
  fixture = await testDatabase(t);
  await seedMarket({ products: PRODUCTS, list: LIST });
});
const mountMarket = () => mount(MarketCard, { props: { today } });

test("Celestial Market draws the current list, catalog names and purchases due today", async () => {
  const card = mountMarket();
  for (const s of ["🌿 Harvest", "green tea", "rice", "2 items left"]) assert.ok(card.text().includes(s));


  productCatalogStore.products = { ...productCatalogStore.products, 3: { name: "salt", type: "food" } };
  shoppingListStore.entries = { ...shoppingListStore.entries, 3: { item: 3, done: "2026-10-10" },
    4: { item: 3, done: "2026-10-20" }, 5: { item: 3, done: "2026-10-30" } };
  await nextTick();
  assert.equal(card.find(".ui-market__soon").exists(), false);
  await card.setProps({ today: "2026-11-08" });
  assert.match(card.text(), /running low soon: salt/);
  productCatalogStore.products = { ...productCatalogStore.products, 1: { name: "black tea", type: "food" } };
  await nextTick();
  assert.match(card.text(), /black tea/);
  card.unmount();
});

test("✓ sparkles the row at once and writes it as bought after the sparkle, once", async t => {
  const w = mountMarket();
  t.after(() => w.unmount());
  const tea = w.findAll(".ui-market__item")[0];
  await tea.find('[aria-label="bought"]').trigger("click");
  await tea.find('[aria-label="bought"]').trigger("click");
  assert.ok(tea.classes().includes("ui-market__item--bought"));
  assert.deepEqual((await readMarketRows()).list, LIST);
  await new Promise(r => setTimeout(r, 700));
  assert.deepEqual((await readMarketRows()).list, { 1: { item: 1, done: "2026-11-05" }, 2: LIST["2"] });
});

test("Celestial Market shows its empty list after the last items are purchased", async t => {
  const card = mountMarket();
  t.after(() => card.unmount());
  await seedMarket({ list: { 1: { ...LIST["1"], done: today }, 2: { ...LIST["2"], done: today } } });
  await nextTick();
  assert.match(card.text(), /Merchant inventory cleared/);
});

test("a bought item back on the list can be bought again; a line that changed meanwhile lets go of the row", async t => {
  const { files, image } = fixture;
  const w = mountMarket();
  t.after(() => w.unmount());
  await w.findAll(".ui-market__item")[0].find('[aria-label="bought"]').trigger("click");
  await new Promise(r => setTimeout(r, 700));
  await seedMarket({ list: { 1: LIST["1"] } });
  const initial = image();
  const replacement = { item: 3, done: null };
  await seedMarket({ list: { 1: replacement }, products: { 3: { name: "Rice", type: "food" } } });
  const updated = image();
  files[DATABASE] = initial;
  await database.refresh();
  await nextTick();
  const tea = () => w.findAll(".ui-market__item")[0];
  assert.ok(!tea().classes().includes("ui-market__item--bought"));
  files[DATABASE] = updated;
  await tea().find('[aria-label="bought"]').trigger("click");
  await new Promise(r => setTimeout(r, 700)); await nextTick();
  assert.deepEqual((await readMarketRows()).list["1"], replacement);
  assert.match(String(Notice.last), /changed meanwhile/);
  assert.ok(!tea().classes().includes("ui-market__item--bought"));   // free again
});

test("🗑: armed by the first click, the second takes the line off unbought",
  async t => {
    const w = mountMarket();
    t.after(() => w.unmount());
    const tea = () => w.findAll(".ui-market__item")[0];

    await tea().find(".ui-market__del").trigger("click");
    assert.ok(tea().find(".ui-market__del").classes().includes("ui-del--armed"));
    assert.equal(tea().find(".ui-market__del").text(), "✓?");
    assert.deepEqual((await readMarketRows()).list, LIST);
    await tea().find(".ui-market__del").trigger("click");
    await new Promise(r => setTimeout(r)); await nextTick();
    assert.deepEqual((await readMarketRows()).list, { 2: LIST["2"] });
  });

test("the scales count recipe needs from the first amount, with a breakdown and a shared total",
  async () => {
    shoppingListStore.entries = {
      1: { item: "chicken thigh", done: null, needs: [
        { dish: "Pilaf", amount: "900 g" }, { dish: "Soup", amount: "400 g" }] },
      2: { item: "rice", done: null, needs: [{ dish: "Pilaf", amount: "2 cups" }] },
      3: { item: "salt", done: null, needs: [{ dish: "Soup", amount: "" }] },
      4: { item: "tea", done: null },
    };
    const w = mountMarket();
    const items = w.findAll(".ui-market__item");
    const need = i => items[i].find(".ui-market__need");

    assert.equal(need(0).text(), "⚖2");
    assert.equal(need(1).text(), "⚖1");
    assert.equal(need(2).exists(), false);
    assert.equal(need(3).exists(), false);
    assert.equal(need(0).attributes("aria-label"), "• Pilaf — 900 g\n• Soup — 400 g\nTotal: 1300 г");
    assert.equal(need(1).attributes("aria-label"), "Pilaf — 2 cups");
  });

test("tap the scales to read a single amount or switch to a recipe breakdown", async t => {
  shoppingListStore.entries = {
    1: { item: 1, done: null, needs: [{ dish: "Pilaf", amount: "200 g" }] },
    2: { item: 2, done: null, needs: [
      { dish: "Pilaf", amount: "80 g" }, { dish: "Soup", amount: "100 g" }] },
  };
  const w = mount(MarketCard, { props: { today }, attachTo: document.body });
  t.after(() => w.unmount());
  const [rice, carrots] = w.findAll("button.ui-market__need");
  const tip = () => document.body.querySelector(".tooltip.ui-tooltip");

  await rice.trigger("click");
  assert.equal(tip().textContent, "Pilaf — 200 g");
  await rice.trigger("pointerleave", { pointerType: "touch" });
  await rice.trigger("click");
  assert.equal(tip(), null);
  await carrots.trigger("pointerdown", { pointerType: "touch" });
  await carrots.trigger("click");
  assert.equal(tip().querySelector("strong").textContent, "Total: 180 г");
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  assert.equal(tip(), null);
});

test("the hover total adds compatible ranges and keeps separate units and literal amounts", async () => {
  const amounts = ["1 кг", "100–150 г", "50–100 г", "2 шт", "по вкусу", "1 банка по 400 г"];
  const needs = amounts.map((amount, index) => ({ amount, dish: `Recipe ${index}` }));
  shoppingListStore.entries = { 1: { item: 1, done: null, needs } };
  const w = mount(MarketCard, { props: { today }, attachTo: document.body });
  const badge = w.get(".ui-market__need");
  const hover = async () => {
    await badge.trigger("pointerenter", { pointerType: "mouse" });
    await new Promise(resolve => setTimeout(resolve, 120));
    return document.body.querySelector(".tooltip.ui-tooltip");
  };
  assert.equal((await hover()).querySelector("strong").textContent,
    "Total: 1,15–1,25 кг + 2 шт + по вкусу + 1 банка по 400 г");
  await badge.trigger("pointerleave");
  shoppingListStore.entries = { 1: { item: 1, done: null, needs: [
    { dish: "A", amount: "½ л" }, { dish: "B", amount: "250 мл" },
  ] } };
  await nextTick();
  assert.equal((await hover()).querySelector("strong").textContent, "Total: ¾ л");
  await badge.trigger("pointerleave");
  shoppingListStore.entries = { 1: { item: 1, done: null, needs: [
    { dish: "A", amount: "200 г" }, { dish: "A", amount: "150 г" },
  ] } };
  await nextTick();
  assert.equal((await hover()).textContent, "• A — 200 г\n• A — 150 г");
  w.unmount();
});

test("✎ opens the item's Edit item window; ＋ the search of items, a new one its Category",
  async t => {
    const windows = testWindows();
    try {
      const w = mountMarket();
      t.after(() => w.unmount());

      await w.findAll(".ui-market__item")[0].find('[aria-label="edit item"]').trigger("click");
      const edit = await windows.next();

      assert.equal(edit.title, "Edit item");
      assert.equal(edit.props.id, 1);
      await edit.close();

      t.mock.method(Search, "pickGrouped", async (_app, _title, find) => find("Kite").at(-1));
      await w.get('.ui-card__title-inner + [aria-label="add item"]').trigger("click");
      const category = await windows.next();

      assert.equal(category.title, "✦ Kite");
      await category.wrapper.findAll(".ui-field-choice")[0].trigger("click");
      await category.submit();
      assert.equal((await readMarketRows()).products[3].name, "Kite");
    } finally { windows.restore(); }
  });
