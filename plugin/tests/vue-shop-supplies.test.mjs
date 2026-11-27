import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { loadMarketFiles } from "./stubs/market.mjs";
import { useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { MARKET_LIST, MARKET_RECORDS, PURCHASES_JSON } from "#/shared/config/index.js";
import { useRewardStore, usePurchaseStore } from "#/entities/shop/index.js";
import { Notice } from "obsidian";

const shoppingListStore = useShoppingListStore();
const rewardStore = useRewardStore();
const purchaseStore = usePurchaseStore();
const productCatalogStore = useProductCatalogStore();

let mount, nextTick, ShopPage, SuppliesPage, testWindows;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  ({ mount } = await import("@vue/test-utils"));
  ({ nextTick } = await import("vue"));
  ShopPage = (await import("#/pages/shop/index.js")).default;
  SuppliesPage = (await import("#/pages/supplies/index.js")).default;
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
const tick = () => new Promise(r => setTimeout(r));

test("Shop: the balance, an affordable reward bought with a click (a purchase line, then drawn again), the rest greyed out", async () => {
  const { files } = vault({ [PURCHASES_JSON]: JSON.stringify({ p1: { date: "2026-11-01", name: "Tea", price: 5 } }) });
  setMaster("- [x] t1 [completion:: 2026-11-01]\n");
  setTaskRecords({ t1: { name: "a quest", difficulty: "epic" } });
  rewardStore.rewards = [{ id: "r1", name: "Coffee", cost: 20 }, { id: "r2", name: "Trip", cost: 500 }];
  purchaseStore.purchases = Object.values(JSON.parse(files[PURCHASES_JSON]));
  const w = mount(ShopPage);
  assert.equal(w.find(".ui-shop__balance-amount").text(), "20");
  const [coffee, trip] = w.findAll(".ui-shop__item");
  assert.equal(trip.attributes("disabled"), "");
  await coffee.trigger("click"); await tick(); await tick();
  assert.deepEqual(JSON.parse(files[PURCHASES_JSON]), { p1: { date: "2026-11-01", name: "Tea", price: 5 }, p2: { date: "2026-11-05", name: "Coffee", price: 20 } });
  assert.equal(Notice.last, "✨ Bought Coffee for 20 gold");
  await coffee.trigger("click"); await tick(); await tick();   // 0 gold left: not again
  assert.equal(Notice.last, "✦ Not enough gold for Coffee");
  purchaseStore.purchases = Object.values(JSON.parse(files[PURCHASES_JSON]));
  await tick();
  assert.equal(w.get(".ui-shop__balance-amount").text(), "0");
  assert.equal(coffee.element.disabled, true);
  w.unmount();
});

test("Shop refreshes its balance when the earned gold changes", async t => {
  const { nextTick } = await import("vue");
  const { applyConfig } = await import("#/shared/config/index.js");
  vault({});
  applyConfig({ difficulties: { epic: { gold: 25 } } });
  t.after(() => applyConfig());
  setMaster("- [x] t1 [completion:: 2026-11-01]");
  setTaskRecords({ t1: { name: "Quest", difficulty: "epic" } });
  purchaseStore.purchases = [];
  const page = mount(ShopPage);
  t.after(() => page.unmount());
  const balance = () => page.get(".ui-shop__balance-amount").text();
  assert.equal(balance(), "25");
  applyConfig({ theme: "gothic", difficulties: { epic: { gold: 25 } } });
  await nextTick();
  assert.equal(balance(), "25");
  applyConfig({ difficulties: { epic: { gold: 30 } } });
  await nextTick();
  assert.equal(balance(), "30");
  setMaster("- [ ] t1");
  await nextTick();
  assert.equal(balance(), "0");
});

test("Supplies updates its purchase forecast and shopping-list status as the two stores change", async t => {
  const tea = { name: "Tea", type: "food" };
  const entries = {
    l1: { item: "m1", done: "2026-10-13" },
    l2: { item: "m1", done: "2026-10-20" },
    l3: { item: "m1", done: "2026-10-27" },
  };
  const { files } = vault({
    [MARKET_LIST]: JSON.stringify(entries), [MARKET_RECORDS]: JSON.stringify({ m1: tea }),
  });
  loadMarketFiles({});
  const page = mount(SuppliesPage);
  t.after(() => page.unmount());
  assert.equal(page.get("h2").text(), "Supplies");
  assert.equal(page.get(".ui-card--hero .ui-supplies").text(), "✦ Nothing bought twice yet");

  loadMarketFiles(files);
  await nextTick();
  assert.equal(page.get(".ui-group-header").text(), "🌿 Harvest");
  assert.equal(page.get(".ui-supplies__row--due .ui-supplies__info").text(), "9 of ~7 days ⏳");

  await page.get(".ui-btn--pill").trigger("click");
  await tick();
  assert.deepEqual(JSON.parse(files[MARKET_LIST]), { ...entries, l4: { item: "m1", done: null } });
  assert.equal(Notice.last, "✦ Tea → Celestial Market");
  shoppingListStore.entries = JSON.parse(files[MARKET_LIST]);
  await nextTick();
  assert.equal(page.get(".ui-supplies__info").text(), "on the shopping list ✦");
  assert.equal(page.find(".ui-btn--pill").exists(), false);

  productCatalogStore.products = { m1: { name: "Herbal tea", type: "health" } };
  await nextTick();
  assert.equal(page.get(".ui-group-header").text(), "✨ Vitality");
  assert.equal(page.get(".ui-supplies__name").text(), "Herbal tea");
});

test("Supplies: ✎ opens the item's Edit item window", async t => {
  const windows = testWindows();
  t.after(() => windows.restore());
  const { files } = vault({
    [MARKET_LIST]: JSON.stringify({
      l1: { item: "m1", done: "2026-10-01" }, l2: { item: "m1", done: "2026-11-01" },
    }),
    [MARKET_RECORDS]: JSON.stringify({ m1: { name: "rice", type: "food" } }),
  });
  loadMarketFiles(files);
  const page = mount(SuppliesPage);
  t.after(() => page.unmount());
  await page.get('[aria-label="edit item"]').trigger("click");
  const edit = await windows.next();

  assert.equal(edit.title, "Edit item");
  assert.deepEqual(edit.props.before, { name: "rice", type: "food" });
  await edit.close();
});

test("a reward can be added, edited and removed without changing its purchase history", async () => {
  const { addReward, saveReward, deleteReward, buy } = await import("#/entities/shop/index.js");
  const { REWARDS, PURCHASES_JSON } = await import("#/shared/config/index.js");
  const { files } = vault();
  const id = await addReward({ name: " Sketch ", cost: "1 200,5" });
  const stored = { name: "Sketch", cost: 1200.5 };
  assert.deepEqual(JSON.parse(files[REWARDS])[id], stored);
  assert.equal(await buy("Sketch", 1200.5, "2025-03-06"), true);
  assert.equal(await saveReward(id, { name: "Sketchbook", cost: "25" }, stored), true);
  assert.equal(await deleteReward(id, stored), false);
  assert.equal(await deleteReward(id, { name: "Sketchbook", cost: 25 }), true);
  assert.deepEqual(JSON.parse(files[REWARDS]), {});
  assert.deepEqual(JSON.parse(files[PURCHASES_JSON]), { p1: { date: "2025-03-06", name: "Sketch", price: 1200.5 } });
});

test("Shop pencil opens an unaffordable reward and Save uses its current editable values", async () => {
  const { REWARDS } = await import("#/shared/config/index.js");
  const { files } = vault({ [REWARDS]: JSON.stringify({ r9: { name: "Trip", cost: 150 } }) });
  const windows = testWindows();
  rewardStore.rewards = [{ id: "r9", name: "Trip", cost: 150 }];
  const widget = mount(ShopPage);
  try {
    await widget.get('[aria-label="Edit reward"]').trigger("click");
    const editor = await windows.next();
    assert.equal(editor.title, "Edit reward");
    const [name, cost] = editor.wrapper.findAll("input");
    assert.equal(name.element.value, "Trip"); assert.equal(cost.element.value, "150");
    await cost.setValue("80,5");
    await editor.submit();
    assert.deepEqual(JSON.parse(files[REWARDS]).r9, { name: "Trip", cost: 80.5 });
    await widget.get('[aria-label="New reward"]').trigger("click");
    const create = await windows.next();
    const fields = create.wrapper.findAll("input");
    await fields[0].setValue("Museum"); await fields[1].setValue("75"); await create.submit();
    assert.deepEqual(JSON.parse(files[REWARDS]).r10, { name: "Museum", cost: 75 });
  } finally { windows.restore(); widget.unmount(); }
});
