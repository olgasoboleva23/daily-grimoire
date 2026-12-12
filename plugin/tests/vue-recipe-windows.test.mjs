import "./stubs/dom.mjs";
import { seedFoodSettings } from "./stubs/health.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { useSettingsStore } from "#/shared/config/index.js";
import { testDatabase, seedMarket, readMarketRows } from "./stubs/database.mjs";

const settingsStore = useSettingsStore();

// The recipe book's windows: the dish form (its ingredients, an
// ingredient's alternatives in their own window, a product picked or edited in the market's
// windows), and 🛒 To the shopping list?, through the test frame as their openers do; the
// searches stubbed. Made-up products only.
const ITEMS = {
  1: { name: "oats", type: "food" }, 2: { name: "milk", type: "food" },
  3: { name: "cocoa", type: "food" }, 9: { name: "soap", type: "care" },
};
const DISH = { name: "Porridge", type: "main", link: "",
  ingredients: [{ item: 1, amount: { value: 1, unit: "cup" }, alt: [{ item: 3, amount: { value: 2, unit: "tsp" } }] },
    { item: 2, amount: null }] };
async function fixture(t, dishes = { 1: DISH }, products = ITEMS) {
  await testDatabase(t);
  await seedFoodSettings({ marks: [] });
  await seedMarket({ products, dishes });
  settingsStore.dishTypes = TYPES;
}
const TYPES = [{ key: "soup", name: "Soups" }, { key: "main", name: "Mains" }];
let Search, testWindows, windows, openDishForm, openCart, foodCatalogStore;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-20" });
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
  ({ openDishForm } = await import("#/features/edit-dish/index.js"));
  foodCatalogStore = (await import("#/features/food-catalog/index.js")).useFoodCatalogStore();
  ({ openCart } = await import("#/features/add-to-list/index.js"));
  windows = testWindows();
});
after(() => windows.restore());

const names = w => w.wrapper.findAll(".setting-item-name").map(n => n.text());
const greyed = w => w.wrapper.find(".ui-window__submit").element.disabled;
const head = w => w.wrapper.findAll(".ui-field-list__line--head .ui-field-list__cell")
  .map(c => c.text());
const lines = w => w.wrapper.findAll(".ui-field-list__line:not(.ui-field-list__line--head)");
const picks = (w, n) => lines(w)[n].findAll(".ui-field-pick__button");
const choices = w => w.wrapper.findAll(".ui-field-choice");
const lit = w => choices(w).filter(c => c.classes("mod-cta")).map(c => c.text());
const dish = async id => (await readMarketRows()).dishes[id];

test("New dish: Name (what was typed), one empty line, Type — lit, Note; Save greyed until a name "
  + "and a line with a product", async t => {
  await fixture(t, {});
  const running = openDishForm({ name: "Stew" });
  const w = await windows.next();

  assert.equal(w.title, "New dish");
  assert.deepEqual(names(w), ["Name", "Ingredients", "Type", "Note"]);
  assert.deepEqual(head(w), ["Product", "Or", "", "Amount", "Unit", ""]);
  assert.equal(w.wrapper.find("input").element.value, "Stew");
  assert.equal(w.wrapper.find("input").attributes("placeholder"), "Dish name");
  assert.equal(lines(w).length, 1);
  assert.equal(lines(w)[0].find("textarea.ui-field-text__input").attributes("placeholder"), "150–200");
  assert.deepEqual(picks(w, 0).map(p => p.text()), ["Choose…", "Choose…"]);
  assert.deepEqual(choices(w).map(c => c.text()), ["—", "Soups", "Mains"]);
  assert.deepEqual(lit(w), ["—"]);
  assert.equal(w.wrapper.find(".ui-window__submit").text(), "Save");
  assert.equal(greyed(w), true);

  t.mock.method(Search, "pick", async (_app, _title, find) => find("").find(p => p.id === 2));
  await picks(w, 0)[0].trigger("click"); await new Promise(r => setTimeout(r));
  assert.equal(picks(w, 0)[0].text(), "milk");
  assert.equal(greyed(w), false);
  await w.wrapper.find("input").setValue("");
  assert.equal(greyed(w), true);
  await w.wrapper.find("input").setValue(" Stew ");
  await w.submit();

  assert.equal(await running, 1);
  assert.deepEqual(await dish(1),
    { name: "Stew", type: "", link: "", ingredients: [{ id: 1, item: 2, amount: null }] });
});

test("Edit dish: its lines (Or «a + b»), its type lit; a chosen product opens Edit item, its new "
  + "name shown after", async t => {
  await fixture(t, { 1: { ...DISH, ingredients: [{ ...DISH.ingredients[0],
    alt: [{ item: 3, amount: null }, { item: 2, amount: null }] }] } });
  const running = openDishForm({ id: 1 });
  const w = await windows.next();

  assert.equal(w.title, "Edit dish");
  assert.deepEqual(picks(w, 0).map(p => p.text()), ["oats", "cocoa + milk"]);
  assert.equal(lines(w)[0].find("textarea.ui-field-text__input").element.value, "1");
  assert.deepEqual(lit(w), ["Mains"]);

  await picks(w, 0)[0].trigger("click");
  const item = await windows.next();

  assert.equal(item.title, "Edit item");
  await item.wrapper.find("input").setValue("rolled oats");
  await item.submit();
  assert.equal(picks(w, 0)[0].text(), "rolled oats");

  await choices(w)[0].trigger("click");   // —: no type
  await w.submit();
  assert.equal(await running, 1);
  assert.equal((await dish(1)).type, "");
});

test("edit quantities and units independently for a product and its alternative", async t => {
  await fixture(t, { 1: { ...DISH, ingredients: [
    { item: 1, amount: { value: 150, to: 200, unit: "g" }, alt: [{ item: 3, amount: { value: 0.5, unit: "tsp" } }] },
    { item: 2, amount: { text: "100 мл (по желанию)" } },
  ] } });
  const running = openDishForm({ id: 1 });
  const w = await windows.next();
  const first = lines(w)[0];
  assert.equal(first.get('[aria-label="Диапазон"]').attributes("aria-checked"), "true");
  assert.equal(lines(w)[1].get('[role="switch"][aria-label="Диапазон"]').attributes("aria-checked"), "false");
  assert.equal(first.get("textarea").element.value, "150–200");
  assert.equal(first.get("select").element.value, "g");
  assert.equal(first.get('option[value="g"]').text(), "г");
  await first.get("select").setValue("kg");
  await first.get("textarea").setValue("1.5 - 2");
  assert.equal(first.get("textarea").element.value, "1,5–2");
  await picks(w, 0)[1].trigger("click");
  const alt = await windows.next();
  assert.equal(lines(alt)[0].get("select").element.value, "tsp");
  await lines(alt)[0].get('[role="switch"][aria-label="Диапазон"]').trigger("click");
  assert.equal(lines(alt)[0].get("textarea").element.value, "½–");
  assert.equal(greyed(alt), true);
  await lines(alt)[0].get("textarea").setValue("½–1");
  await lines(alt)[0].get("select").setValue("tbsp");
  await alt.submit();
  await w.submit();
  assert.equal(await running, 1);
  assert.deepEqual((await dish(1)).ingredients, [
    { id: 1, item: 1, amount: { value: 1.5, to: 2, unit: "kg" }, alt: [{ id: 2, item: 3, amount: { value: 0.5, to: 1, unit: "tbsp" } }] },
    { id: 3, item: 2, amount: { text: "100 мл (по желанию)" } },
  ]);
});

test("Edit dish: changed meanwhile, the notice, the window stays; a gone dish: no window",
  async t => {
    await fixture(t);
    const running = openDishForm({ id: 1 });
    const w = await windows.next();

    await seedMarket({ dishes: { 1: { ...DISH, name: "Oat porridge" } } });
    await w.submit();
    assert.equal(Notice.last, "✦ dish could not be saved. Open it again to edit.");
    assert.equal(windows.all.includes(w), true);
    await w.close();
    assert.equal(await running, null);

    assert.equal(await openDishForm({ id: 7 }), null);
    assert.equal(Notice.last, "✦ that dish is gone");
    assert.equal(windows.all.length, 0);
  });

test("Or: «Instead of …», a table of Product and Amount; OK gives the lines with a product",
  async t => {
    await fixture(t);
    const running = openDishForm({ id: 1 });
    const w = await windows.next();

    await picks(w, 0)[1].trigger("click");
    const alt = await windows.next();

    assert.equal(alt.title, "Instead of oats");
    assert.deepEqual(names(alt), ["Products"]);
    assert.deepEqual(head(alt), ["Product", "", "Amount", "Unit", ""]);
    assert.deepEqual(picks(alt, 0).map(p => p.text()), ["cocoa"]);
    assert.equal(lines(alt)[0].find("textarea.ui-field-text__input").element.value, "2");
    assert.equal(alt.wrapper.find(".ui-window__submit").text(), "OK");

    await alt.wrapper.find(".ui-field-list__more button").trigger("click");
    await alt.wrapper.find(".ui-field-list__more button").trigger("click");
    t.mock.method(Search, "pick", async (_app, _title, find) => find("").find(p => p.id === 2));
    await picks(alt, 1)[0].trigger("click"); await new Promise(r => setTimeout(r));
    await lines(alt)[1].find("textarea.ui-field-text__input").setValue(" 1 glass ");
    await alt.submit();   // the third line has no product: dropped

    assert.equal(picks(w, 0)[1].text(), "cocoa + milk");
    await w.submit();
    assert.equal(await running, 1);
    assert.deepEqual((await dish(1)).ingredients[0].alt,
      [{ id: 2, item: 3, amount: { value: 2, unit: "tsp" } }, { id: 4, item: 2, amount: { text: "1 glass" } }]);
    assert.deepEqual(DISH.ingredients[0].alt, [{ item: 3, amount: { value: 2, unit: "tsp" } }]);
  });

test("Instead of …: closed, the line keeps its alternatives", async t => {
  await fixture(t);
  const running = openDishForm({ id: 1 });
  const w = await windows.next();

  await picks(w, 0)[1].trigger("click");
  await (await windows.next()).close();
  assert.equal(picks(w, 0)[1].text(), "cocoa");
  await w.close();
  await running;
});

test("To the shopping list?: the dish, a fixed table (Buy, Product, Amount): main lines ticked, "
  + "alternatives (↳) not; amounts editable; Add puts the ticked ones", async t => {
  await fixture(t);
  const [d] = foodCatalogStore.recipes.dishes;
  const running = openCart(d);
  const w = await windows.next();

  assert.equal(w.title, "To the shopping list?");
  assert.deepEqual(names(w), ["Dish", "Products"]);
  assert.equal(w.wrapper.find(".ui-field__control .ui-field__label").text(), "Porridge");
  assert.deepEqual(head(w), ["Buy", "Product", "Amount"]);
  assert.equal(w.wrapper.find(".ui-field-list__more").exists(), false);
  assert.deepEqual(lines(w).map(l => [l.find("input[type=checkbox]").element.checked,
    l.find(".ui-field__label").text(), l.find("textarea.ui-field-text__input").element.value]),
  [[true, "oats", "1 чашка"], [false, "↳ cocoa", "2 ч. л."], [true, "milk", ""]]);
  assert.equal(lines(w)[0].find("textarea.ui-field-text__input").attributes("placeholder"), "500 г");
  assert.equal(w.wrapper.find(".ui-window__submit").text(), "Add");

  await lines(w)[1].find("input[type=checkbox]").setValue(true);
  await lines(w)[2].find("input[type=checkbox]").setValue(false);
  await lines(w)[0].find("textarea.ui-field-text__input").setValue("2 cups");
  await w.submit();

  assert.deepEqual(await running, { added: 2, joined: 0 });
  assert.deepEqual((await readMarketRows()).list, { 1: {item: 1, done: null, needs: [{dish: "Porridge", amount: "2 cups"}]},
    2: {item: 3, done: null, needs: [{dish: "Porridge", amount: "2 ч. л."}]} });
  assert.match(Notice.last, /2 → Celestial Market/);
  assert.deepEqual(d.ingredients[0].amount, { value: 1, unit: "cup" });   // the dish given is not changed
});

test("To the shopping list?: nothing ticked, the notice, nothing added", async t => {
  await fixture(t);
  const [d] = foodCatalogStore.recipes.dishes;
  const running = openCart(d);
  const w = await windows.next();

  for (const l of lines(w)) await l.find("input[type=checkbox]").setValue(false);
  await w.submit();
  assert.match(Notice.last, /nothing ticked/);
  assert.deepEqual((await readMarketRows()).list, {});
  await w.close();
  assert.equal(await running, null);
});

test("the dish form offers active products and keeps stored ingredients when only the name changes", async t => {
  await fixture(t, { 1: DISH }, { ...ITEMS, 3: { ...ITEMS[3], deleted: true } });
  const before = await dish(1);
  const running = openDishForm({ id: 1 });
  const w = await windows.next();

  assert.deepEqual([...w.props.products.keys()], [1, 2]);
  await w.wrapper.find("input").setValue("Weekend porridge");
  await w.submit();
  assert.equal(await running, 1);
  assert.deepEqual(await dish(1), { ...before, name: "Weekend porridge" });
});
