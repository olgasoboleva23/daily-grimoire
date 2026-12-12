import { seedFoodSettings, productMeal, dishMeal } from "./stubs/health.mjs";
import { testDatabase, seedFood, seedMarket, readMarketRows } from "./stubs/database.mjs";
import { readFoodFrequency, removeEaten, logEaten } from "#/entities/food-log/index.js";
// Recipe writes, product lookup and shopping-list writes against an in-memory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { editProduct, ProductOperations, useProductCatalogStore } from "#/entities/product/index.js";
import { addDish, Dish, DishOperations, editDish, removeDish } from "#/entities/dish/index.js";
import { MarketOverview } from "#/widgets/market/model/marketOverview.js";
import { productsToList } from "#/features/add-to-list/scenario/productsToList.js";
import { addToMarket } from "#/features/add-to-list/scenario/addItem.js";
import { loadFood } from "#/pages/food/ui/Diary.vue";
import { Search } from "#/shared/ui/Search/index.ts";
import { pickRecipeNote } from "#/features/edit-dish/ui/pickRecipeNote.js";
import { Notice } from "obsidian";
import { FoodJournal } from "#/pages/food/model/foodJournal.js";
import { KINDS } from "#/entities/doc/index.js";
import { currentMarket } from "./stubs/market.mjs";

const foodCatalogStore = useFoodCatalogStore();

globalThis.window = { moment: () => ({ format: () => "2026-11-20" }) };

const ingredients = [{ item: 1, amount: { value: 2 } }, { item: 2, amount: null }];
const dish = { name: "Soup", ingredients, link: "" };
const products = { 1: { name: "Peas", type: "food", marks: [1] },
  2: { name: "Beans", type: "food", marks: [1, 2] }, 3: { name: "Glue", type: "home" } };
async function fixture(t, market = {}) {
  const result = await testDatabase(t);
  await seedFoodSettings({ marks: [{ id: 1, icon: "A", name: "A" }, { id: 2, icon: "B", name: "B" }] });
  await seedMarket({ products, dishes: { 1: dish }, ...market });
  return result;
}
const storedDish = async id => (await readMarketRows()).dishes[id];
const storedList = async () => (await readMarketRows()).list;

test("a dish joins products in ingredient order and counts each mark once", async t => {
  await fixture(t);
  const data = foodCatalogStore.recipes;
  assert.deepEqual(data.dishes[0].marks, [1, 2]);
  assert.deepEqual(data.dishes[0].ingredients.map(i => i.name), ["Peas", "Beans"]);
  const date = "2026-11-20", log = { [date]: { eaten: [dishMeal(1), productMeal(1), dishMeal(8)] } };
  const [day] = new FoodJournal({ ...await loadFood(), log, journals: [], courses: [] }).week([date]);
  assert.deepEqual(day.counts, { 1: 2, 2: 1 });
  assert.deepEqual(day.items.map(i => [i.kind, i.name]),
    [["dish", "Soup"], ["product", "Peas"], ["dish", "8"]]);
  await seedMarket({ products: { 1: { ...products[1], deleted: true } } });
  const missing = foodCatalogStore.recipes.dishes[0];
  assert.equal(missing.missing, true);
  assert.equal(missing.ingredients[0].name, "1");
});

test("choices sort mixed food by recent date, distinct log days, then name", async t => {
  await fixture(t);
  const data = await loadFood();
  await seedFood({
    "2026-11-20": { eaten: [productMeal(1)] }, "2026-11-14": { eaten: [productMeal(2)] },
    "2026-11-12": { eaten: [dishMeal(1), dishMeal(1)] }, "2026-11-21": { eaten: [dishMeal(1)] },
  });
  const choices = async () => new FoodJournal(data).choices(await readFoodFrequency("2026-11-14", "2026-11-20"));
  const first = await choices();
  assert.deepEqual(first.map(c => [c.kind, c.id, c.recent]), [["product", 1, true], ["product", 2, true], ["dish", 1, false]]);
  assert.deepEqual(first[2].ingredients, ["Peas","Beans"]);
  assert.equal(first[2].icons,"AB");
  assert.deepEqual((await readFoodFrequency("2026-11-14", "2026-11-20")).get("dish:1"),
    { item: dishMeal(1), count: 2, last: null });
  await removeEaten("2026-11-20", 1);
  await removeEaten("2026-11-14", 2);
  await removeEaten("2026-11-21", 5);
  await logEaten("2026-11-10", productMeal(2));
  assert.deepEqual((await choices()).map(c => [c.kind, c.id]), [["product", 2], ["dish", 1], ["product", 1]]);
});

test("dish writes allocate distinct IDs, reject bad links and reserve archived IDs", async t => {
  await fixture(t, { dishes: {} });
  const ids = await Promise.all([addDish(dish), addDish(dish)]);
  assert.deepEqual(ids, [1,2]);
  assert.equal(await editDish(1, { ...dish, link: "gone.md" }), false);
  assert.equal(await addDish({ ...dish, link: "bad.txt" }), null);
  const before = await DishOperations.find(2);
  assert.equal(await removeDish(2), true);
  assert.deepEqual(await storedDish(2), { ...before, deleted: true });
  assert.equal(await DishOperations.find(2), null);
  assert.equal(await editDish(2, dish), false);
  assert.equal(await addDish(dish), 3);
});

test("market amounts are merged by product and kept by dish across concurrent clicks", async t => {
  await fixture(t, { list: { 1: { item: 1, done: null },
    2: { item: 2, done: "2026-11-20" } } });
  const stew = { item: 1, amount: "900 g", dish: "Stew [large]" };
  const side = { item: 2, amount: "", dish: "Side" };
  const results = await Promise.all([
    productsToList([stew, stew, side, { ...side, item: 3 }, { ...side, item: 99 }]),
    productsToList([{ ...stew, dish: "Soup", amount: "400 g" }, side,
      { ...side, dish: "Salad", amount: "[to taste]" }]),
  ]);
  assert.deepEqual(results, [{ added: 1, joined: 1 }, { added: 0, joined: 2 }]);
  assert.deepEqual(await productsToList([stew, side]), { added: 0, joined: 0 });
  assert.deepEqual(await productsToList([]), { added: 0, joined: 0 });
  assert.deepEqual(await storedList(), {
    1: { item: 1, done: null, needs: [{ dish: "Stew (large)", amount: "900 g" }, { dish: "Soup", amount: "400 g" }] },
    2: { item: 2, done: "2026-11-20" },
    3: { item: 2, done: null, needs: [{ dish: "Side", amount: "" }, { dish: "Salad", amount: "(to taste)" }] },
  });
  const rows = new MarketOverview(currentMarket(), "2026-11-11").groups.flatMap(g => g.rows);
  assert.deepEqual(rows.find(r => r.id === 2).needs,
    [{ dish: "Side", amount: "" }, { dish: "Salad", amount: "(to taste)" }]);
});

test("manual and recipe additions share an open row and keep purchases", async t => {
  const history = { 1: { item: 1, done: "2026-11-20" } };
  await fixture(t, { list: history });
  const results = await Promise.all([
    addToMarket("Peas", "food", 1),
    productsToList([{ item: 1, dish: "Soup", amount: "200 g" }]),
  ]);

  assert.deepEqual(results, [true, { added: 0, joined: 1 }]);
  assert.deepEqual(await storedList(), { ...history, 2: { item: 1, done: null, needs: [{ dish: "Soup", amount: "200 g" }] } });
});

test("a new shopping list keeps both amounts on its first product line", async t => {
  await fixture(t);
  const lines = [
    { item: 1, dish: "Stew", amount: "4" }, { item: 1, dish: "Soup", amount: "2" },
  ];
  assert.deepEqual(await productsToList(lines), { added: 1, joined: 0 });
  assert.deepEqual(await storedList(), { 1: {item: 1, done: null, needs: [{dish: "Stew", amount: "4"}, {dish: "Soup", amount: "2"}]} });
});

test("a new dish stores product IDs and the selected note path", async t => {
  const { files } = await fixture(t);
  files["Steps.md"] = "Mix";
  const id = await addDish({ ...dish, name: " Stew ", link: "Steps.md" });

  assert.deepEqual(await DishOperations.find(id), {
    name: "Stew", type: "", ingredients: ingredients.map((row, i) => ({ ...row, id: 3 + i })), link: "Steps.md",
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
  const displayed = async () => foodCatalogStore.recipes.dishes.find(d => d.id === id).type;
  assert.equal(await displayed(), "soup");
  try {
    applyConfig({ dishTypes: [] });
    assert.equal(await displayed(), "");
    const before = await DishOperations.find(id);
    assert.equal(await editDish(id, { ...dish, name: "Renamed", type: "", link: "Steps.md" }, {
      before, offeredTypes: [],
    }), true);
    assert.equal((await storedDish(id)).type, "soup");
  } finally { applyConfig(); }
  assert.equal(await displayed(), "soup");
  const before = await DishOperations.find(id);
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
  await fixture(t, { products: { ...products, 4: { name: "Mint", type: "food" } } });
  const before = await ProductOperations.find(1);

  assert.equal(await editProduct(1, { ...before, name: "Green peas" }, before), true);
  assert.deepEqual(useProductCatalogStore().foods, [
    { id: 1, name: "Green peas", type: "food", marks: [1] },
    { id: 2, name: "Beans", type: "food", marks: [1, 2] },
    { id: 4, name: "Mint", type: "food", marks: [] },
  ]);
  assert.deepEqual((await DishOperations.find(1)).ingredients, ingredients.map((row, i) => ({ ...row, id: i + 1 })));
});

test("an ingredient stores alternatives with separate amounts and can clear them", async t => {
  await fixture(t, { products: { ...products, 4: { name: "Mint", type: "food" } } });
  const line = { item: 1, amount: { value: 2 },
    alt: [{ item: 2, amount: { value: 3 } }, { amount: { value: 1 } }, { item: 4, amount: { text: "a pinch" } }] };
  const id = await addDish({ ...dish, ingredients: [line] });
  const alt = [{ id: 4, item: 2, amount: { value: 3 } }, { id: 5, item: 4, amount: { text: "a pinch" } }];
  const stored = async () => (await storedDish(id)).ingredients;
  assert.deepEqual(await stored(), [{ id: 3, item: 1, amount: { value: 2 }, alt }]);
  await editDish(id, { ...dish, ingredients: [{
    ...line, id: 3, alt: [{ id: 4, item: 2, amount: { value: 7 } }, { id: 5, item: 4, amount: { value: 1 } }],
  }] });
  assert.deepEqual((await stored())[0].alt, [{ id: 4, item: 2, amount: { value: 7 } }, { id: 5, item: 4, amount: { value: 1 } }]);
  assert.deepEqual(line.alt[0].amount, { value: 3 });
  await editDish(id, { ...dish, ingredients: [{ ...line, id: 3, alt: [{ amount: { value: 1 } }] }] });
  assert.deepEqual(await stored(), [{ id: 3, item: 1, amount: { value: 2 } }]);
  const loaded = foodCatalogStore.recipes.dishes.find(d => d.id === id);
  assert.deepEqual(loaded.ingredients[0].alt, []);
});

test("editDish rejects a stale record and keeps the newer ingredients", async t => {
  const { image } = await fixture(t);
  const updated = { ...dish, ingredients: [{ item: 1, amount: { value: 200, unit: "g" } }] };
  const initial = await DishOperations.find(1);
  const before = initial;

  assert.equal(await editDish(1, updated), true);
  const saved = image();
  assert.equal(await editDish(1, { ...initial, name: "Renamed" }, { before }), false);
  assert.equal(image(), saved);
  assert.match(Notice.last, /dish could not be saved/);
});

test("a catalog dish serializes its recipe fields and keeps its stored ID", async t => {
  const stored = { ...dish, type: "soup", link: "Steps.md" };
  await fixture(t, { dishes: { 1: stored } });
  const data = await loadFood();
  const { Dish } = await import("#/entities/dish/index.js");
  const [model] = Dish.list(data);

  assert.equal(model.id, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(model)), {
    ...stored, ingredients: ingredients.map((row, i) => ({ ...row, id: i + 1 })),
  });
  assert.equal(foodCatalogStore.recipes.dishes[0].id, 1);
});

test("an invalid ingredient amount leaves the stored dish intact", async t => {
  const { image } = await fixture(t);
  const original = image();
  assert.equal(await editDish(1, { ...dish, ingredients: [{ item: 1, amount: 2 }] }), false);
  assert.equal(image(), original);
  assert.match(Notice.last, /ingredients\.0\.amount/);
});

test("ingredients and alternatives accept only declared measurement units", async t => {
  const { image } = await fixture(t);
  const line = { item: 1, amount: { value: 1, unit: "kg" } };
  const alternative = { item: 2, amount: { value: 2, unit: "g" } };
  assert.equal(await editDish(1, { ...dish, ingredients: [{ ...line, alt: [alternative] }] }), true);
  const saved = image();
  const unknown = { value: 1, unit: "scoop" };
  for (const ingredient of [
    { ...line, amount: unknown },
    { ...line, alt: [{ ...alternative, amount: unknown }] },
  ]) {
    assert.equal(await editDish(1, { ...dish, ingredients: [ingredient] }), false);
    assert.equal(image(), saved);
  }
});

test("new ingredients and alternatives must reference existing products", async t => {
  const { image } = await fixture(t);
  const original = image();
  const missing = { item: 99, amount: null };
  const main = { ...dish, ingredients: [missing] };
  const alternative = { ...dish, ingredients: [{ ...ingredients[0], alt: [missing] }] };

  for (const input of [main, alternative]) {
    await assert.rejects(seedMarket({ dishes: { 2: input } }), /ingredient or alternative product no longer exists/i);
    await assert.rejects(seedMarket({ dishes: { 1: input } }), /ingredient or alternative product no longer exists/i);
    assert.equal(await addDish(input), null);
    assert.match(Notice.last, /ingredient or alternative product no longer exists/i);
    assert.equal(await editDish(1, input), false);
    assert.match(Notice.last, /ingredient or alternative product no longer exists/i);
    assert.equal(image(), original);
  }
  assert.equal(await addDish(dish), 2);
});
