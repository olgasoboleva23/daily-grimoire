import { testDatabase, seedFood, seedMarket, readMarketRows } from "./stubs/database.mjs";
import { readFoodFrequency, removeEaten, logEaten } from "#/entities/food-log/index.js";
// Recipe writes, product lookup and shopping-list writes against an in-memory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readRecipes } from "#/features/food-catalog/index.js";
import { editProduct, foodProducts, readMarketItem } from "#/entities/product/index.js";
import { addDish, editDish, readDish, removeDish } from "#/entities/dish/index.js";
import { MarketOverview } from "#/widgets/market/model/marketOverview.js";
import { productsToList } from "#/features/add-to-list/scenario/productsToList.js";
import { addToMarket } from "#/features/add-to-list/scenario/addItem.js";
import { loadFood } from "#/pages/food/ui/index.vue";
import { Search } from "#/shared/ui/Search/index.ts";
import { pickRecipeNote } from "#/features/edit-dish/ui/pickRecipeNote.js";
import { Notice } from "obsidian";
import { FoodJournal } from "#/pages/food/model/foodJournal.js";
import { FOOD_DATA } from "#/shared/config/index.js";
import { KINDS } from "#/entities/doc/index.js";
import { vault } from "./stubs/vault.mjs";
import { currentMarket } from "./stubs/market.mjs";

globalThis.window = { moment: () => ({ format: () => "2026-11-20" }) };

const ingredients = [{ item: "m1", amount: { value: 2 } }, { item: "m2", amount: null }];
const dish = { name: "Soup", ingredients, link: "" };
const products = { m1: { name: "Peas", type: "food", marks: ["a"] },
  m2: { name: "Beans", type: "food", marks: ["a", "b"] }, m3: { name: "Glue", type: "home" } };
async function fixture(t, market = {}) {
  const result = await testDatabase(t, vault({
    [FOOD_DATA]: JSON.stringify({ marks: [{ tag: "a", icon: "A" }, { tag: "b", icon: "B" }] }),
  }));
  await seedMarket({ products, dishes: { d1: dish }, ...market });
  return result;
}
const storedDish = async id => (await readMarketRows()).dishes[id];
const storedList = async () => (await readMarketRows()).list;

test("a dish joins products in ingredient order and counts each mark once", async t => {
  await fixture(t);
  const data = await readRecipes();
  assert.deepEqual(data.dishes[0].marks, ["a", "b"]);
  assert.deepEqual(data.dishes[0].ingredients.map(i => i.name), ["Peas", "Beans"]);
  const date = "2026-11-20", log = { [date]: { eaten: ["d1", "m1", "d8"] } };
  const [day] = new FoodJournal({ ...await loadFood(), log, journals: [], courses: [] }).week([date]);
  assert.deepEqual(day.counts, { a: 2, b: 1 });
  assert.deepEqual(day.items.map(i => [i.kind, i.name]),
    [["dish", "Soup"], ["item", "Peas"], ["dish", "d8"]]);
  await seedMarket({ products: { m1: { ...products.m1, deleted: true } } });
  const missing = (await readRecipes()).dishes[0];
  assert.equal(missing.missing, true);
  assert.equal(missing.ingredients[0].name, "m1");
});

test("choices sort mixed food by recent date, distinct log days, then name", async t => {
  await fixture(t);
  const data = await loadFood();
  await seedFood({
    "2026-11-20": { eaten: ["m1"] }, "2026-11-14": { eaten: ["m2"] },
    "2026-11-12": { eaten: ["d1", "d1"] }, "2026-11-21": { eaten: ["d1"] },
  });
  const choices = async () => new FoodJournal(data).choices(await readFoodFrequency("2026-11-14", "2026-11-20"));
  const first = await choices();
  assert.deepEqual(first.map(c => [c.id,c.recent]), [["m1",true],["m2",true],["d1",false]]);
  assert.deepEqual(first[2].ingredients, ["Peas","Beans"]);
  assert.equal(first[2].icons,"AB");
  assert.deepEqual((await readFoodFrequency("2026-11-14", "2026-11-20")).get("d1"),
    { item: "d1", count: 2, last: null });
  await removeEaten("2026-11-20", 0);
  await removeEaten("2026-11-14", 0);
  await removeEaten("2026-11-21", 0);
  await logEaten("2026-11-10", "m2");
  assert.deepEqual((await choices()).map(c => c.id), ["m2","d1","m1"]);
});

test("dish writes allocate distinct IDs, reject bad links and reserve archived IDs", async t => {
  await fixture(t, { dishes: {} });
  const ids = await Promise.all([addDish(dish), addDish(dish)]);
  assert.deepEqual(ids, ["d1","d2"]);
  assert.equal(await editDish("d1", { ...dish, link: "gone.md" }), false);
  assert.equal(await addDish({ ...dish, link: "bad.txt" }), null);
  assert.equal(await removeDish("d2"), true);
  assert.deepEqual(await storedDish("d2"), { ...dish, type: "", deleted: true });
  assert.equal(await readDish("d2"), null);
  assert.equal(await editDish("d2", dish), false);
  assert.equal(await addDish(dish), "d3");
});

test("market amounts are merged by product and kept by dish across concurrent clicks", async t => {
  await fixture(t, { list: { 1: { item: "m1", done: null },
    2: { item: "m2", done: "2026-11-20" } } });
  const stew = { item: "m1", amount: "900 g", dish: "Stew [large]" };
  const side = { item: "m2", amount: "", dish: "Side" };
  const results = await Promise.all([
    productsToList([stew, stew, side, { ...side, item: "m3" }, { ...side, item: "m99" }]),
    productsToList([{ ...stew, dish: "Soup", amount: "400 g" }, side,
      { ...side, dish: "Salad", amount: "[to taste]" }]),
  ]);
  assert.deepEqual(results, [{ added: 1, joined: 1 }, { added: 0, joined: 2 }]);
  assert.deepEqual(await productsToList([stew, side]), { added: 0, joined: 0 });
  assert.deepEqual(await productsToList([]), { added: 0, joined: 0 });
  assert.deepEqual(await storedList(), {
    1: { item: "m1", done: null, needs: [{ dish: "Stew (large)", amount: "900 g" }, { dish: "Soup", amount: "400 g" }] },
    2: { item: "m2", done: "2026-11-20" },
    3: { item: "m2", done: null, needs: [{ dish: "Side", amount: "" }, { dish: "Salad", amount: "(to taste)" }] },
  });
  const rows = new MarketOverview(currentMarket(), "2026-11-11").groups.flatMap(g => g.rows);
  assert.deepEqual(rows.find(r => r.id === "m2").needs,
    [{ dish: "Side", amount: "" }, { dish: "Salad", amount: "(to taste)" }]);
});

test("manual and recipe additions share an open row and keep purchases", async t => {
  const history = { 1: { item: "m1", done: "2026-11-20" } };
  await fixture(t, { list: history });
  const results = await Promise.all([
    addToMarket("Peas", "food", "m1"),
    productsToList([{ item: "m1", dish: "Soup", amount: "200 g" }]),
  ]);

  assert.deepEqual(results, [true, { added: 0, joined: 1 }]);
  assert.deepEqual(await storedList(), { ...history, 2: { item: "m1", done: null, needs: [{ dish: "Soup", amount: "200 g" }] } });
});

test("a new shopping list keeps both amounts on its first product line", async t => {
  await fixture(t);
  const lines = [
    { item: "m1", dish: "Stew", amount: "4" }, { item: "m1", dish: "Soup", amount: "2" },
  ];
  assert.deepEqual(await productsToList(lines), { added: 1, joined: 0 });
  assert.deepEqual(await storedList(), { 1: {item: "m1", done: null, needs: [{dish: "Stew", amount: "4"}, {dish: "Soup", amount: "2"}]} });
});

test("a new dish stores product IDs and the selected note path", async t => {
  const { files } = await fixture(t);
  files["Steps.md"] = "Mix";
  const id = await addDish({ ...dish, name: " Stew ", link: "Steps.md" });

  assert.deepEqual(await readDish(id), {
    name: "Stew", type: "", ingredients, link: "Steps.md",
  });
});

test("a recipe note can be created from the dish title and linked to the dish",
  async t => {
    const { files } = await fixture(t);
    files["Old.md"] = "x";
    const seen = [];
    t.mock.method(Search, "pick", async (_app, _title, choices) => {
      seen.push(choices("").map(c => c.isNew ? `+ ${c.name}` : c.path).slice(0, 1));
      seen.push(choices("").some(c => c.path === "Old.md"));
      seen.push(choices("Borscht")[0].name);
      return choices("")[0];
    });

    const link = await pickRecipeNote("Stew");
    const id = await addDish({ ...dish, name: "Stew", link });
    const path = `${KINDS.recipe.folder}/Stew.md`;

    assert.deepEqual(seen, [["+ Stew"], true, "Borscht"]);
    assert.match(files[path], /type: recipe/);
    assert.match(files[path], /## Steps/);
    assert.equal((await storedDish(id)).link, path);
  });

test("dishes keep their type across edits while it is hidden in settings", async t => {
  const { applyConfig } = await import("#/shared/config/index.js");
  const { files } = await fixture(t);
  files["Steps.md"] = "Mix";
  const id = await addDish({ ...dish, type: " soup ", link: "Steps.md" });
  const displayed = async () => (await readRecipes()).dishes.find(d => d.id === id).type;
  assert.equal(await displayed(), "soup");
  try {
    applyConfig({ dishTypes: [] });
    assert.equal(await displayed(), "");
    const before = JSON.stringify(await readDish(id));
    assert.equal(await editDish(id, { ...dish, name: "Renamed", type: "", link: "Steps.md" }, {
      before, offeredTypes: [],
    }), true);
    assert.equal((await storedDish(id)).type, "soup");
  } finally { applyConfig(); }
  assert.equal(await displayed(), "soup");
  const before = JSON.stringify(await readDish(id));
  const offeredTypes = ["soup", "main", "dessert"];
  assert.equal(await editDish(id, { ...dish, name: "Renamed", type: "main" }, {
    before, offeredTypes,
  }), true);
  assert.equal(await displayed(), "main");
  assert.equal((await storedDish(id)).link, "");
  assert.equal(await editDish(id, dish), true);
  assert.equal((await storedDish(id)).type, "");
});

test("foodProducts returns current names and marks for food records only", async t => {
  await fixture(t, { products: { ...products, m4: { name: "Mint", type: "food" } } });
  const before = await readMarketItem("m1");

  assert.equal(await editProduct("m1", { ...before, name: "Green peas" }, before), true);
  assert.deepEqual(await foodProducts(), [
    { id: "m1", name: "Green peas", marks: ["a"] },
    { id: "m2", name: "Beans", marks: ["a", "b"] },
    { id: "m4", name: "Mint", marks: [] },
  ]);
  assert.deepEqual((await readDish("d1")).ingredients, ingredients);
});

test("an ingredient stores alternatives with separate amounts and can clear them", async t => {
  await fixture(t, { products: { ...products, m4: { name: "Mint", type: "food" } } });
  const line = { item: "m1", amount: { value: 2 },
    alt: [{ item: "m2", amount: { value: 3 } }, { amount: { value: 1 } }, { item: "m4", amount: { text: "a pinch" } }] };
  const id = await addDish({ ...dish, ingredients: [line] });
  const alt = [{ item: "m2", amount: { value: 3 } }, { item: "m4", amount: { text: "a pinch" } }];
  const stored = async () => (await storedDish(id)).ingredients;
  assert.deepEqual(await stored(), [{ item: "m1", amount: { value: 2 }, alt }]);
  await editDish(id, { ...dish, ingredients: [{
    ...line, alt: [{ item: "m2", amount: { value: 7 } }, { item: "m4", amount: { value: 1 } }],
  }] });
  assert.deepEqual((await stored())[0].alt, [{ item: "m2", amount: { value: 7 } }, { item: "m4", amount: { value: 1 } }]);
  assert.deepEqual(line.alt[0].amount, { value: 3 });
  await editDish(id, { ...dish, ingredients: [{ ...line, alt: [{ amount: { value: 1 } }] }] });
  assert.deepEqual(await stored(), [{ item: "m1", amount: { value: 2 } }]);
  const loaded = (await readRecipes()).dishes.find(d => d.id === id);
  assert.deepEqual(loaded.ingredients[0].alt, []);
});

test("editDish rejects a stale record and keeps the newer ingredients", async t => {
  const { image } = await fixture(t);
  const updated = { ...dish, ingredients: [{ item: "m1", amount: { value: 200, unit: "g" } }] };
  const initial = await readDish("d1");
  const before = JSON.stringify(initial);

  assert.equal(await editDish("d1", updated), true);
  const saved = image();
  assert.equal(await editDish("d1", { ...initial, name: "Renamed" }, { before }), false);
  assert.equal(image(), saved);
  assert.match(Notice.last, /dish could not be saved/);
});

test("a catalog dish serializes its recipe fields and keeps its stored ID", async t => {
  const stored = { ...dish, type: "soup", link: "Steps.md" };
  await fixture(t, { dishes: { d1: stored } });
  const data = await loadFood();
  const { Dish } = await import("#/entities/dish/index.js");
  const [model] = Dish.list(data);

  assert.equal(model.id, "d1");
  assert.deepEqual(JSON.parse(JSON.stringify(model)), stored);
  assert.equal((await readRecipes()).dishes[0].id, "d1");
});

test("an invalid ingredient amount leaves the stored dish intact", async t => {
  const { image } = await fixture(t);
  const original = image();
  assert.equal(await editDish("d1", { ...dish, ingredients: [{ item: "m1", amount: 2 }] }), false);
  assert.equal(image(), original);
  assert.match(Notice.last, /ingredients\.0\.amount/);
});

test("ingredients and alternatives accept only declared measurement units", async t => {
  const { image } = await fixture(t);
  const line = { item: "m1", amount: { value: 1, unit: "kg" } };
  const alternative = { item: "m2", amount: { value: 2, unit: "g" } };
  assert.equal(await editDish("d1", { ...dish, ingredients: [{ ...line, alt: [alternative] }] }), true);
  const saved = image();
  const unknown = { value: 1, unit: "scoop" };
  for (const ingredient of [
    { ...line, amount: unknown },
    { ...line, alt: [{ ...alternative, amount: unknown }] },
  ]) {
    assert.equal(await editDish("d1", { ...dish, ingredients: [ingredient] }), false);
    assert.equal(image(), saved);
  }
});

test("new ingredients and alternatives must reference existing products", async t => {
  const { image } = await fixture(t);
  const original = image();
  const missing = { item: "m99", amount: null };
  const main = { ...dish, ingredients: [missing] };
  const alternative = { ...dish, ingredients: [{ ...ingredients[0], alt: [missing] }] };

  for (const input of [main, alternative]) {
    await assert.rejects(seedMarket({ dishes: { d2: input } }), /ingredient or alternative product no longer exists/i);
    await assert.rejects(seedMarket({ dishes: { d1: input } }), /ingredient or alternative product no longer exists/i);
    assert.equal(await addDish(input), null);
    assert.match(Notice.last, /ingredient or alternative product no longer exists/i);
    assert.equal(await editDish("d1", input), false);
    assert.match(Notice.last, /ingredient or alternative product no longer exists/i);
    assert.equal(image(), original);
  }
  assert.equal(await addDish(dish), "d2");
});
