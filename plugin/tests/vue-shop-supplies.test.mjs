import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { MARKET_LIST, MARKET_RECORDS, PURCHASES_JSON, TASKS } from "#/shared/config/index.js";
import { Notice } from "obsidian";

let mount, h, defineComponent, ShopWidget, SuppliesWidget, taskStore, testWindows;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  ({ taskStore } = await import("#/entities/task/index.js"));
  ({ mount } = await import("@vue/test-utils"));
  ({ h, defineComponent } = await import("vue"));
  ShopWidget = (await import("#/pages/shop/ui/index.vue")).default;
  SuppliesWidget = (await import("#/pages/supplies/ui/index.vue")).default;
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
// the view inside a stand-in for its card's body, the host's retry provided
const inBody = (C, data, retry = () => {}) =>
  mount(defineComponent({ render: () => h("div", { class: "body" }, [h(C, { state: { data } })]) }), { global: { provide: { retry } } });
const tick = () => new Promise(r => setTimeout(r));

test("Shop: the balance, an affordable reward bought with a click (a purchase line, then drawn again), the rest greyed out", async () => {
  const { files } = vault({ [PURCHASES_JSON]: JSON.stringify({ p1: { date: "2026-11-01", name: "Tea", price: 5 } }) });
  taskStore.put(`${TASKS}/Master.md`, "- [x] t1 [completion:: 2026-11-01]\n");
  taskStore.putRecords({ t1: { name: "a quest", difficulty: "epic" } });
  let retried = 0;
  const w = inBody(ShopWidget, { balance: 25, items: [
    { id: "r1", name: "Coffee", cost: 20, affordable: true }, { id: "r2", name: "Trip", cost: 500, affordable: false },
  ] }, () => retried++);
  assert.equal(w.find(".ui-shop__balance-amount").text(), "25");
  const [coffee, trip] = w.findAll(".ui-shop__item");
  assert.equal(trip.attributes("disabled"), "");
  await coffee.trigger("click"); await tick(); await tick();
  assert.deepEqual(JSON.parse(files[PURCHASES_JSON]), { p1: { date: "2026-11-01", name: "Tea", price: 5 }, p2: { date: "2026-11-05", name: "Coffee", price: 20 } });
  assert.equal(Notice.last, "✨ Bought Coffee for 20 gold");
  assert.equal(retried, 1);
  await coffee.trigger("click"); await tick(); await tick();   // 0 gold left: not again
  assert.equal(Notice.last, "✦ Not enough gold for Coffee");
  assert.equal(retried, 1);
});

test("Supplies: the rows by category, running low puts one back on the list; a listed one has no button", async () => {
  const { files } = vault({
    [MARKET_LIST]: JSON.stringify({ l1: {item: "m1", done: null} }), [MARKET_RECORDS]: JSON.stringify({ m1: { name: "rice", type: "food" } }),
  });
  const w = inBody(SuppliesWidget, { empty: false, groups: [{ label: "🌿 Harvest", rows: [
    { name: "tea", type: "food", due: true, listed: false, info: "9 of ~7 days ⏳" },
    { name: "milk", type: "food", due: false, listed: true, info: "on the shopping list ✦" },
  ] }] });
  assert.equal(w.find(".ui-group-header").text(), "🌿 Harvest");
  const [tea, milk] = w.findAll(".ui-supplies__row");
  assert.ok(tea.classes().includes("ui-supplies__row--due"));
  assert.equal(milk.find("button").exists(), false);
  await tea.find("button").trigger("click"); await tick();
  assert.deepEqual(JSON.parse(files[MARKET_LIST]), { l1: {item: "m1", done: null},
    l2: {item: "m2", done: null} });
  assert.deepEqual(JSON.parse(files[MARKET_RECORDS]).m2, { name: "tea", type: "food" });
  assert.equal(Notice.last, "✦ tea → Celestial Market");
});

test("Supplies: ✎ opens the item's Edit item window", async () => {
  const windows = testWindows();

  vault({ [MARKET_RECORDS]: JSON.stringify({ m1: { name: "rice", type: "food" } }) });
  try {
    const w = inBody(SuppliesWidget, { empty: false, groups: [{ label: "🌿 Harvest", rows: [
      { id: "m1", name: "rice", type: "food", due: false, listed: true, info: "" },
    ] }] });

    await w.find('[aria-label="edit item"]').trigger("click");
    const edit = await windows.next();

    assert.equal(edit.title, "Edit item");
    assert.deepEqual(edit.props.before, { name: "rice", type: "food" });
    await edit.close();
  } finally { windows.restore(); }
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
  const widget = inBody(ShopWidget, { balance: 0, items: [{ id: "r9", name: "Trip", cost: 150, affordable: false }] });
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
