import { mountCard } from "./stubs/widget.mjs";
import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";
import { Notice } from "obsidian";

let mount, View, MarketCard, Search, testWindows;
// the note: green tea on line 3, rice on line 5
const NOTE = JSON.stringify({ l1: {item: "m1", done: null},
    l2: {item: "m2", done: null} });
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  ({ mount } = await import("@vue/test-utils"));
  ({ CelestialMarket: View, MarketCard } = await import("#/widgets/market/index.js"));
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
const data = {
  empty: false, left: "2 items left", soon: "salt",
  groups: [{ label: "🌿 Harvest", rows: [{ listId: "l1", id: "m1", name: "green tea" }, { listId: "l2", id: "m2", name: "rice" }] }],
};

test("Celestial Market: items by group, what runs low, how many are left", () => {
  const text = mount(View, { props: { state: { data } } }).text();
  for (const s of ["🌿 Harvest", "green tea", "rice", "running low soon: salt", "2 items left"]) assert.match(text, new RegExp(s));
});

test("✓ sparkles the row at once and writes it as bought after the sparkle, once", async () => {
  const { files } = vault({ [MARKET_LIST]: NOTE });
  const w = mount(View, { props: { state: { data } } });
  const tea = w.findAll(".ui-market__item")[0];
  await tea.find('[aria-label="bought"]').trigger("click");
  await tea.find('[aria-label="bought"]').trigger("click");
  assert.ok(tea.classes().includes("ui-market__item--bought"));
  assert.equal(files[MARKET_LIST], NOTE);
  await new Promise(r => setTimeout(r, 700));
  assert.deepEqual(JSON.parse(files[MARKET_LIST]), { l1: { item: "m1", done: "2026-11-05" }, l2: { item: "m2", done: null } });
});

test("Celestial Market's note missing: Create …", () => {
  const w = mount(View, { props: { state: { data: { missing: true, path: "x/Celestial Market.md" } } } });
  assert.equal(w.text(), "✦ Create x/Celestial Market.md");
});

test("a bought item back on the list can be bought again; a line that changed meanwhile lets go of the row", async () => {
  const { reactive, nextTick } = await import("vue");
  const state = reactive({ data });
  const { files } = vault({ [MARKET_LIST]: NOTE });
  const w = mount(View, { props: { state } });
  await w.findAll(".ui-market__item")[0].find('[aria-label="bought"]').trigger("click");
  await new Promise(r => setTimeout(r, 700));
  // written: the list comes back without it, then with it again (unticked in the note)
  state.data = { ...data, groups: [{ label: "🌿 Harvest", rows: [{ listId: "l2", id: "m2", name: "rice" }] }] }; await nextTick();
  state.data = data; await nextTick();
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
    const { nextTick } = await import("vue");
    const { files } = vault({ [MARKET_LIST]: NOTE });
    const w = mount(View, { props: { state: { data } } });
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
    const rows = [
      { listId: "l1", id: "m1", name: "chicken thigh", needs: [
        { dish: "Pilaf", amount: "900 g" }, { dish: "Soup", amount: "400 g" }] },
      { listId: "l2", id: "m2", name: "rice", needs: [{ dish: "Pilaf", amount: "2 cups" }] },
      { listId: "l3", id: "m3", name: "salt", needs: [{ dish: "Soup", amount: "" }] },
      { line: 7, id: "m4", name: "tea", needs: [] },
    ];
    const w = mount(View, { props: { state: { data: { ...data, groups: [{ label: "x", rows }] } } } });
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
      const w = mount(View, { props: { state: { data } } });

      await w.findAll(".ui-market__item")[0].find('[aria-label="edit item"]').trigger("click");
      const edit = await windows.next();

      assert.equal(edit.title, "Edit item");
      assert.equal(edit.props.id, "m1");
      await edit.close();

      t.mock.method(Search, "pickGrouped", async (_app, _title, find) => find("Kite").at(-1));
      const card = mountCard(MarketCard, data);
      t.after(() => card.unmount());
      await card.get('.ui-card__title-inner + [aria-label="add item"]').trigger("click");
      const category = await windows.next();

      assert.equal(category.title, "✦ Kite");
      await category.wrapper.findAll(".ui-field-choice")[0].trigger("click");
      await category.submit();
      assert.equal(JSON.parse(files[MARKET_RECORDS]).m3.name, "Kite");
    } finally { windows.restore(); }
  });
