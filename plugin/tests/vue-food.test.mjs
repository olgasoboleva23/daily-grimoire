import "./stubs/dom.mjs";
import { productMeal, dishMeal } from "./stubs/health.mjs";
import { seedFoodSettings, readFoodSettings } from "./stubs/health.mjs";
import { seedTasks, setMaster } from "./stubs/task-data.mjs";
import { test, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { testDatabase, seedFood, seedMarket, seedMeasurements } from "./stubs/database.mjs";
import { readLog } from "./stubs/health.mjs";
import { FoodDay } from "#/entities/food-log/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import { useCourseStore } from "#/entities/course/index.js";
import { seedCourses } from "./stubs/courses.mjs";
import { forFood } from "#/pages/food/lib/food.js";

const taskStore = useTaskStore();

let mount, FoodPage, loadFood, DEFAULT_MARKS, Search, testWindows;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-04" });   // a Wednesday
  const utils = await import("@vue/test-utils");
  mount = utils.mount;
  utils.enableAutoUnmount(afterEach);
  ({ default: FoodPage, loadFood } = await import("#/pages/food/ui/Diary.vue"));
  ({ DEFAULT_MARKS } = await import("#/entities/food-log/index.js"));
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
});
const tick = () => new Promise(r => setTimeout(r));
const LOG = { "2026-11-02": { eaten: [productMeal(1, 1), productMeal(2, 2), dishMeal(1, 3)], note: "сыпь" } };
// a stored course (made-up)
const REC = {
  start: "2026-11-02", meds: [{ name: "мастодинон", code: "МА", times: ["morning", "evening"], ranges: [{ from: 1, to: 2 }] }],
  notes: "", marks: { "2026-11-03": { "МА🌙": "✅" } }, dayNotes: {},
};
const data = () => ({
  today: "2026-11-04", marks: DEFAULT_MARKS,
  items: [{ id: 1, name: "каша с 4 ч", type: "food", marks: [1] },
    { id: 2, name: "кофе с бзм", type: "food", marks: [3] }],
  dishes: [{ id: 1, record: {
    name: "оладьи", ingredients: [{ item: 1, amount: null }], link: "",
  } }],
});

async function seedJournal() {
  const { items, dishes } = data();

  await seedMarket({
    products: Object.fromEntries(items.map(({ id, ...item }) => [id, item])),
    dishes: Object.fromEntries(dishes.map(({ id, record }) => [id, record])),
  });
  await seedFood(LOG);
  await seedCourses({ 1: REC });
}

test("the food page: the week, a row a day: what was eaten with its marks, the marks counted, the journal the next day, the course, the note", async t => {
  await testDatabase(t);
  await seedJournal();
  await seedMeasurements({}, {
    1: { name: "Высыпания", reasons: [], lag: 1, entries: { "2026-11-03": { level: 2, reasons: ["🍰"] } } },
  });
  const went = [];
  const w = mount(FoodPage, { props: { state: { data: data() } }, global: {
    provide: { ui: { go: (...args) => went.push(args) } },
  } });
  await tick();
  const rows = w.findAll(".ui-table__row");

  assert.equal(rows.length, 7);
  assert.match(w.find(".ui-food__week").text(), /Nov 2 – Nov 8/);
  const mon = rows[0];

  assert.deepEqual(mon.findAll(".ui-food__item-name").map(i => i.text()),
    ["каша с 4 ч 🍫", "кофе с бзм 🥛↓", "🍲 оладьи 🍫"]);
  assert.deepEqual(mon.findAll(".ui-food__count").map(c => c.text()), ["2", "", "1"]);
  assert.equal(mon.find(".ui-food__level").text(), "2");   // Высыпания on the 3rd
  assert.ok(w.findAll(".ui-table__head").map(h => h.text()).includes("Высыпания +1d"));   // the next day's, said in its head
  assert.equal(mon.find(".ui-food__course").text(), "💊");
  await mon.find(".ui-food__course").trigger("click");
  await mon.find(".ui-food__course").trigger("click", { mod: true });
  assert.deepEqual(went.map(([page, params, e]) => [page, params, !!e.mod]),
    [["meds", {}, false], ["meds", {}, true]]);
  assert.equal(mon.find(".ui-food__med").text(), "МА");
  assert.equal(mon.find(".ui-food__med").attributes("aria-label"), "мастодинон: not taken");
  assert.ok(mon.find(".ui-food__med").classes().includes("ui-food__med--not"));   // no ✅ that day
  assert.ok(!rows[1].find(".ui-food__med").classes().includes("ui-food__med--not"));
  assert.equal(rows[2].find(".ui-food__course").exists(), false);   // the course is over
  assert.equal(mon.find(".ui-food__note textarea").element.value, "сыпь");
  assert.ok(rows[2].classes().includes("ui-food__row--today"));
});

test("the food page: ‹ › step a week; × takes an eaten one off; a note typed is written", async t => {
  await testDatabase(t);
  await seedJournal();
  const day = async date => (await readLog(date, date))[date];
  const w = mount(FoodPage, { props: { state: { data: data() } } });

  await w.find('[aria-label="previous week"]').trigger("click");
  assert.match(w.find(".ui-food__week").text(), /Oct 26 – Nov 1/);
  await w.find('[aria-label="next week"]').trigger("click"); await tick();
  await w.findAll(".ui-table__row")[0].findAll(".ui-food__off")[1].trigger("click"); await tick();
  assert.deepEqual(await day("2026-11-02"), { id: 1, eaten: [productMeal(1, 1), dishMeal(1, 3)], note: "сыпь" });
  const input = w.findAll(".ui-table__row")[1].find(".ui-food__note textarea");

  input.element.value = "ок";
  await input.trigger("change"); await tick();
  assert.deepEqual(await day("2026-11-03"), { id: 2, eaten: [], note: "ок" });
});

test("loadFood: the foods, marks and medication courses", async t => {
  await testDatabase(t);
  await seedFoodSettings({ marks: [{ id: 1, icon: "🍫", name: "какао" }] });
  await seedCourses({ 1: { ...REC, marks: {
    "2026-11-02": { "МА🌙": "✅" }, "2026-11-03": { "МА🌙": "❌" },
  } } });
  await seedMarket({
    products: { 1: { name: "чай", type: "food" }, 2: { name: "мыло", type: "care" } },
    dishes: { 1: { name: "чай с мёдом", ingredients: [{ item: 1, amount: null }], link: "" } },
  });
  const d = await loadFood();

  assert.deepEqual(d.items, [{ id: 1, name: "чай", type: "food", marks: [] }]);
  assert.deepEqual(d.dishes.map(x => x.id), [1]);
  assert.deepEqual(d.marks.map(m => m.icon), ["🍫"]);
  const courses = useCourseStore().courses.map(forFood);
  assert.deepEqual(courses.map(({ course, name }) => ({
    id: course.id, name, start: course.start, days: course.days,
  })), [{ id: 1, name: "мастодинон", start: "2026-11-02", days: 2 }]);
  assert.deepEqual([...courses[0].days], [
    ["2026-11-02", [{ code: "МА", name: "мастодинон", taken: true }]],
    ["2026-11-03", [{ code: "МА", name: "мастодинон", taken: false }]],
  ]);
});

test("the food page updates its training column when a completion moves to another day", async t => {
  await testDatabase(t);
  const { nextTick } = await import("vue");
  taskStore.records = new Map([[5, { name: "gym" }]]);
  setMaster("- [x] 5 [completion:: 2026-11-02]");
  const w = mount(FoodPage, { props: { state: { data: { ...data(), taskId: 5 } } } });
  t.after(() => w.unmount());
  await tick();
  const rows = w.findAll(".ui-table__row");

  assert.ok(w.findAll(".ui-table__head").map(h => h.text()).includes("🏋"));
  assert.equal(rows[0].find(".ui-food__trained").text(), "✓");
  assert.equal(rows[1].find(".ui-food__trained").text(), "");
  setMaster("- [x] 5 [completion:: 2026-11-03]");
  await nextTick();
  assert.equal(rows[0].get(".ui-food__trained").text(), "");
  assert.equal(rows[1].get(".ui-food__trained").text(), "✓");
});

test("loadFood: an empty catalog uses the default marks and has no training task", async t => {
  await testDatabase(t);
  const d = await loadFood();

  assert.deepEqual([d.marks, d.items, d.dishes, useCourseStore().courses, d.taskId],
    [DEFAULT_MARKS, [], [], [], null]);
});

test("setFoodNote, removeEaten: one day of the food journal changed", async t => {
  await testDatabase(t);
  await seedJournal();
  const { removeEaten, setFoodNote } = await import("#/entities/food-log/index.js");

  await setFoodNote("2026-11-02", " пятна ");
  assert.equal((await readLog("2026-11-02", "2026-11-02"))["2026-11-02"].note, "пятна");
  await removeEaten("2026-11-02", 2);
  assert.deepEqual((await readLog("2026-11-02", "2026-11-02"))["2026-11-02"].eaten, [productMeal(1, 1), dishMeal(1, 3)]);
});

test("saveMarks trims the values, assigns an ID and preserves the training task", async t => {
  const FOOD = { marks: [{ id: 2, icon: "🥛", name: "молоко" }], task: 5 };
  await testDatabase(t);
  await seedTasks({ 5: { name: "Gym" } });
  await seedFoodSettings(FOOD);
  const { saveMarks } = await import("#/entities/food-log/index.js");

  await saveMarks([...FOOD.marks, { icon: " 🍓 ", name: " ягоды " }]);
  assert.deepEqual(await readFoodSettings(), {
    ...FOOD, marks: [...FOOD.marks, { id: 4, icon: "🍓", name: "ягоды" }],
  });
});

test("logEaten appends a serving and keeps the day's note", async t => {
  await testDatabase(t);
  await seedJournal();
  const { logEaten } = await import("#/entities/food-log/index.js");
  const date = "2026-11-02";

  await logEaten(date, productMeal(1));
  assert.deepEqual((await readLog(date, date))[date], {
    id: 1, eaten: [...LOG[date].eaten, productMeal(1, 4)], note: LOG[date].note,
  });
});

test("the food page: a dish eaten opens its window, a product its Edit item window", async t => {
  await testDatabase(t);
  await seedJournal();
  const windows = testWindows();

  try {
    const w = mount(FoodPage, { props: { state: { data: data() } } });
    await tick();
    const [porridge, , pancakes] = w.findAll(".ui-table__row")[0].findAll(".ui-food__item-name");

    await pancakes.trigger("click"); await tick();
    assert.equal(windows.all.length, 1);
    const dish = await windows.next();
    assert.equal(dish.title, "🍲 оладьи");
    assert.deepEqual(dish.props, { dish: 1 });
    await dish.close();

    await porridge.trigger("click");
    const edit = await windows.next();

    assert.equal(edit.title, "Edit item");
    assert.equal(edit.props.id, 1);
    await edit.close();
  } finally { windows.restore(); }
});

test("the food page: ⚙ opens diary settings with the saved marks", async t => {
  await testDatabase(t);
  const marks = [{ id: 1, icon: "🍫", name: "какао" }];
  const windows = testWindows();

  await seedFoodSettings({ marks });
  try {
    const w = mount(FoodPage, { props: { state: { data: data() } } });

    await w.find('[aria-label="Diary settings"]').trigger("click");
    const edit = await windows.next();

    assert.equal(edit.title, "✦ Diary settings");
    assert.deepEqual(edit.props.marks, marks);
    await edit.close();
  } finally { windows.restore(); }
});

test("diary export reads saved days beyond the visible week and keeps mark edits local", async t => {
  const { decode } = await import("@toon-format/toon");
  const { flushPromises } = await import("@vue/test-utils");
  await testDatabase(t);
  await seedJournal();
  await seedTasks({ 5: { name: "Gym" } }, "- [x] 5 [completion:: 2026-11-03]");
  await seedFoodSettings({ task: 5, marks: DEFAULT_MARKS });
  await seedFood({
    "2026-11-03": { eaten: [dishMeal(1), dishMeal(1)], note: 'Ужин, "дома"' },
    "2026-11-04": { note: "outside range" },
  });
  await seedMeasurements({}, {
    1: { name: "Кожа", reasons: [], lag: 1, entries: {
      "2026-11-04": { level: 0, reasons: ["чай, кофе", "сон"] },
    } },
  });

  const windows = testWindows();
  const original = window.require;
  const files = new Map();
  t.after(() => { windows.restore(); window.require = original; });
  window.require = module => {
    if (module === "electron") return { remote: { dialog: {
      showSaveDialog: async ({ defaultPath }) => ({ filePath: defaultPath }),
    } } };
    assert.equal(module, "node:fs/promises");
    return { writeFile: async (name, text) => { files.set(name, text); } };
  };

  const w = mount(FoodPage, { props: { state: { data: loadFood() } } });
  await w.get('[aria-label="previous week"]').trigger("click");
  await tick();
  assert.match(w.get(".ui-food__week").text(), /Oct 26/);
  await w.get('[aria-label="Diary settings"]').trigger("click");
  const { wrapper } = await windows.next();
  const panel = wrapper.get(".ui-foldable-panel");
  const marks = wrapper.get(".ui-field-list");
  const firstName = () => marks.findAll("textarea")[1];
  await firstName().setValue("Draft");
  await panel.get("button").trigger("click");
  const [from, to] = panel.findAll('input[type="date"]');
  await from.setValue("2026-11-02");
  await to.setValue("2026-11-03");
  await panel.get('[aria-label="TOON"]').trigger("click");
  await panel.get('[aria-label="File example"]').trigger("click");
  const example = await windows.next();
  const content = () => example.wrapper.get("pre").element.textContent;
  const sample = decode(content());
  assert.equal(sample[0].courses[0].meds[0].taken, true);
  assert.deepEqual(sample[0].journals[0].reasons, ["Sleep", "Walk"]);
  const [json, csvView] = example.wrapper.findAll(".ui-field-choice__group button");
  await csvView.trigger("click");
  assert.equal(content().trim().split(/\r?\n/)[0], Object.keys(sample[0]).join(","));
  await json.trigger("click");
  assert.deepEqual(JSON.parse(content()), sample);
  await example.close();
  assert.equal(files.size, 0);
  const save = panel.get(".mod-cta");
  assert.equal(save.text(), "Export");
  await save.trigger("click");
  await flushPromises();
  assert.equal(files.size, 1);
  const days = decode(files.get("food_2026-11-02_2026-11-03.toon"));
  assert.deepEqual(Object.keys(sample[0]), Object.keys(days[0]));
  assert.deepEqual(days.map(d => d.date), ["2026-11-02", "2026-11-03"]);
  assert.deepEqual(days[0].items.map(i => i.kind), ["product", "product", "dish"]);
  assert.deepEqual(days[1].items, Array(2).fill({ kind: "dish", name: "оладьи" }));
  assert.deepEqual(days[1].marks[0], { name: DEFAULT_MARKS[0].name, count: 2 });
  assert.deepEqual(days[1].journals, [
    { name: "Кожа", level: 0, reasons: ["чай, кофе", "сон"], on: "2026-11-04" },
  ]);
  assert.deepEqual(days.map(d => d.trained), [false, true]);
  assert.deepEqual(days.map(d => d.courses[0].meds[0].taken), [false, true]);
  assert.equal(days[1].note, 'Ужин, "дома"');

  await from.setValue("2026-11-03");
  await panel.get('[aria-label="CSV"]').trigger("click");
  await save.trigger("click");
  await flushPromises();
  const csv = files.get("food_2026-11-03_2026-11-03.csv");
  assert.match(csv, /^\uFEFFdate,items,marks,journals,trained,courses,note\r\n2026-11-03,/);
  assert.ok(csv.includes(",true,"));
  assert.ok(csv.endsWith(',"Ужин, ""дома"""\r\n'));
  assert.equal(firstName().element.value, "Draft");
  assert.deepEqual((await readFoodSettings()).marks, DEFAULT_MARKS);
  assert.match(w.get(".ui-food__week").text(), /Oct 26/);
});

test("＋ on a day: the search of products and dishes; one picked is logged, a new product " +
  "or dish first gets its window", async t => {
  await testDatabase(t);
  await seedMarket({
    products: { 1: { name: "Peas", type: "food" } },
    dishes: { 1: { name: "Soup", ingredients: [{ item: 1, amount: null }], link: "" } },
  });
  const windows = testWindows(), logged = async () => (await readLog("2026-11-02", "2026-11-02"))["2026-11-02"].eaten;
  const answers = [
    hits => hits.find(c => c.kind === "dish"), hits => hits.find(c => c.create === "product"),
    hits => hits.find(c => c.create === "dish"),
  ];

  t.mock.method(Search, "pick", async (_app, title, find) => {
    assert.equal(title, "What was eaten…");
    const hits = find("Peas");

    assert.deepEqual(hits.slice(-2).map(c => c.create), ["product", "dish"]);
    return answers.shift()(hits);
  });
  try {
    const w = mount(FoodPage, { props: { state: { data: data() } } });
    await tick();
    const add = () => w.findAll(".ui-table__row")[0].find('[aria-label="add what was eaten"]');

    await add().trigger("click"); await tick(); await tick();
    assert.deepEqual(await logged(), [dishMeal(1, 1)]);
    await add().trigger("click");
    const product = await windows.next();

    assert.equal(product.title, "New product");
    await product.submit(); await tick();
    assert.deepEqual(await logged(), [dishMeal(1, 1), productMeal(2, 2)]);
    await add().trigger("click");
    const dish = await windows.next();

    assert.equal(dish.title, "New dish");
    assert.equal(dish.wrapper.find("input").element.value, "Peas");
    await dish.close(); await tick();
    assert.deepEqual(await logged(), [dishMeal(1, 1), productMeal(2, 2)]);
  } finally { windows.restore(); }
});

test("archived dishes and products keep their names and marks on eaten days and stay out of the picker", async t => {
  await testDatabase(t);
  await seedMarket({
    products: { 1: { name: "Свёкла", type: "food", marks: [1] },
      2: { name: "Кефир", type: "food", marks: [2], deleted: true } },
    dishes: { 1: { name: "Борщ", ingredients: [{ item: 1 }], deleted: true } },
  });
  await seedFood({ "2026-11-02": { eaten: [dishMeal(1), productMeal(2)] } });
  const w = mount(FoodPage, { props: { state: { data: await loadFood() } } });
  await tick();
  const day = w.findAll(".ui-table__row")[0];

  assert.match(day.text(), /Кефир \(deleted\) 🥛/);
  assert.match(day.text(), /Борщ \(deleted\) 🍫/);
  assert.equal(day.find(".ui-food__count").text(), "1");
  let choices;
  t.mock.method(Search, "pick", async (_app, _title, find) => { choices = find(""); });
  await day.find('[aria-label="add what was eaten"]').trigger("click");
  await tick();
  assert.deepEqual(choices.map(c => c.name), ["Свёкла"]);
});

test("two Food tabs keep their chosen weeks after edits, including across New Year", async t => {
  await testDatabase(t);
  await seedFood({
    "2026-12-27": { note: "before" }, "2026-12-28": { note: "Monday" },
    "2027-01-03": { note: "Sunday" }, "2027-01-04": { note: "next Monday" },
  });
  const props = { state: { data: { ...data(), today: "2027-01-01" } } };
  const reads = t.mock.method(FoodDay, "watch");
  const a = mount(FoodPage, { props }), b = mount(FoodPage, { props });
  await tick();
  assert.equal(reads.mock.callCount(), 1);
  const notes = w => w.findAll(".ui-food__note textarea").map(field => field.element.value);
  assert.deepEqual(notes(a), ["Monday", "", "", "", "", "", "Sunday"]);
  await b.find('[aria-label="next week"]').trigger("click");
  await tick();
  assert.deepEqual(notes(b), ["next Monday", "", "", "", "", "", ""]);
  const sunday = a.findAll(".ui-food__note textarea")[6];
  sunday.element.value = "saved Sunday";
  await sunday.trigger("change"); await tick();
  assert.equal(notes(a)[6], "saved Sunday");
  assert.equal(notes(b)[0], "next Monday");
  await b.find('[aria-label="previous week"]').trigger("click"); await tick();
  assert.deepEqual(notes(b), notes(a));
});

test("Food tabs keep the selected week and recipe search when switching back", async t => {
  const { app } = await testDatabase(t);
  app.workspace.on = app.metadataCache.on = () => ({ off() {} });
  HTMLElement.prototype.isShown = () => true;
  await seedJournal();
  const { default: Food } = await import("#/pages/food/index.js");
  const { reactive } = await import("vue");
  const state = reactive({ tab: "diary", course: "all" });
  const w = mount(Food, {
    props: { state }, global: { provide: { ui: { state: { food: state } } } },
    attachTo: document.body,
  });
  await tick();
  await w.get('[aria-label="previous week"]').trigger("click");
  const week = w.get(".ui-food__week").text();

  await w.get('[data-tab="recipes"]').trigger("click");
  await tick();
  await w.get(".ui-recipes__search").setValue("оладьи");
  assert.equal(w.findAll(".ui-recipes__name").length, 1);

  await w.get('[data-tab="diary"]').trigger("click");
  assert.equal(w.get(".ui-food__week").text(), week);
  await w.get('[data-tab="recipes"]').trigger("click");
  assert.equal(w.get(".ui-recipes__search").element.value, "оладьи");
});

test("Planning picks recipe by name, stretches breakfast, logs a suggestion and shops once", async t => {
  t.mock.method(window, "setInterval", () => 0);
  const { app } = await testDatabase(t);
  app.workspace.on = app.metadataCache.on = () => ({ off() {} });
  HTMLElement.prototype.isShown = () => true;
  await seedJournal();
  const { default: Food } = await import("#/pages/food/index.js");
  const { reactive } = await import("vue");
  const { readMarketRows } = await import("./stubs/database.mjs");
  const state = reactive({ tab: "planning", course: "all" });
  const windows = testWindows();
  t.after(() => windows.restore());
  const w = mount(Food, {
    props: { state }, global: { provide: { ui: { state: { food: state } } } },
    attachTo: document.body,
  });
  await tick();
  t.mock.method(Search, "pick", async (_app, _title, find) => find("олад")[0]);
  const days = w.findAll(".meal-grid__days button");
  await days[0].trigger("click");
  assert.equal(days[0].attributes("aria-pressed"), "true");
  await w.findAll("button").find(b => b.text() === "today").trigger("click");
  assert.equal(days[2].attributes("aria-pressed"), "true");
  await w.get('[aria-label="Add to plan · Breakfast · 2026-11-04"]').trigger("click");
  await tick();
  assert.match(w.get(".meal-grid__compact").text(), /оладьи/);
  await w.get(".meal-grid__grip").trigger("keydown", { key: "ArrowRight" });
  await tick();
  assert.equal(w.findAll(".meal-grid__segments button").length, 2);
  await w.get('[data-tab="diary"]').trigger("click");
  await tick();
  await w.get('[aria-label="Eaten · оладьи"]').trigger("click");
  await tick();
  assert.equal((await readLog("2026-11-04", "2026-11-04"))["2026-11-04"].eaten[0].id, 1);
  await w.get('[data-tab="planning"]').trigger("click");
  await tick();
  assert.equal(w.findAll(".meal-grid__eaten").length, 1);
  await w.get('[aria-label="Add to plan · Dinner · 2026-11-05"]').trigger("click");
  await tick();
  await w.findAll("button").find(b => b.text().includes("Shopping ·")).trigger("click");
  const cart = await windows.next();
  assert.match(cart.wrapper.text(), /каша/);
  await cart.submit();
  assert.equal(Object.values((await readMarketRows()).list)[0].item, 1);
});

test("Planning links an existing non-Pool task and reacts to completion and undo", async t => {
  t.mock.method(window, "setInterval", () => 0);
  await testDatabase(t);
  await seedJournal();
  await seedTasks({ 42: { name: "Cook dinner", area: "body", difficulty: "easy" } },
    "- [ ] 42 [due:: 2026-11-05]");
  const { MealPlanOperations } = await import("#/entities/food-log/index.js");
  const { TaskOperations } = await import("#/entities/task/index.js");
  const { default: Planning } = await import("#/pages/food/ui/Planning/index.vue");
  const windows = testWindows();
  t.after(() => windows.restore());
  await MealPlanOperations.add(3, "2026-11-05", dishMeal(1));
  const w = mount(Planning);
  await tick();
  await tick();
  t.mock.method(Search, "pick", async (_app, _title, find) => find("Cook")[0]);
  await w.findAll("button").find(b => b.text().includes("Calendar ·")).trigger("click");
  const calendar = await windows.next();

  await calendar.wrapper.get(".ui-field-pick__button").trigger("click");
  await tick();
  assert.match(calendar.wrapper.text(), /Already scheduled/);
  await calendar.submit();
  assert.equal(taskStore.occurrences.length, 1);
  assert.ok(taskStore.foodIds.has(42));
  const undo = await TaskOperations.schedule(taskStore.occurrences[0], "2026-11-05", true);

  await tick();
  assert.equal(w.get(".meal-grid__segments").text(), "cooked");
  await undo();
  await tick();
  assert.equal(w.get(".meal-grid__segments").text(), "cook");
});

test("meal settings persist order, cooking, names and archive across windows", async t => {
  t.mock.method(window, "setInterval", () => 0);
  await testDatabase(t);
  await seedJournal();
  const { default: Planning } = await import("#/pages/food/ui/Planning/index.vue");
  const { MealPlanOperations } = await import("#/entities/food-log/index.js");
  const windows = testWindows();
  t.after(() => windows.restore());
  const w = mount(Planning);
  const labels = () => w.findAll(".meal-grid__label").map(el => el.text());
  const edit = async () => {
    await w.get('[aria-label="Meal slots"]').trigger("click");
    return windows.next();
  };
  await tick();
  assert.deepEqual(labels(), ["Breakfast", "Lunch", "Dinner", "Snack"]);
  assert.match(w.text(), /0 \/ 28/);
  const first = await edit();
  const button = (win, name) => win.wrapper.findAll("button").find(b => b.text().includes(name));
  await button(first, "Add meal").trigger("click");
  await first.wrapper.findAll("textarea").at(-1).setValue("Brunch");
  await first.wrapper.findAll("input[type=checkbox]").at(-1).setValue(true);
  await first.wrapper.findAll(".meal-slots__handle").at(-1).trigger("keydown", { key: "ArrowUp" });
  await first.submit();
  await tick();
  assert.deepEqual(labels(), ["Breakfast", "Lunch", "Dinner", "Brunch", "Snack"]);
  assert.match(w.text(), /0 \/ 35/);
  const { useFoodSettingsStore } = await import("#/entities/food-log/index.js");
  const id = useFoodSettingsStore().slots[3].id;
  await MealPlanOperations.add(id, "2026-11-05", dishMeal(1));
  await tick();
  assert.match(w.text(), /1 \/ 35 · Cooking 1/);

  const second = await edit();
  await second.wrapper.findAll("button").filter(b => b.text() === "Archive")[3].trigger("click");
  await second.submit();
  await tick();
  assert.match(w.text(), /0 \/ 28 · Cooking 0/);
  assert.ok(labels().includes("Brunch (archived)"));
  assert.equal(w.findAll(".meal-grid__empty").length, 28);
  const third = await edit();
  await third.wrapper.get(".ui-foldable-panel__toggle").trigger("click");
  await button(third, "Restore").trigger("click");
  await third.wrapper.findAll("textarea").at(-1).setValue("Late breakfast");
  await third.submit();
  await tick();
  assert.equal(useFoodSettingsStore().slots.at(-1).id, id);
  assert.equal(labels().at(-1), "Late breakfast");
  assert.match(w.text(), /1 \/ 35 · Cooking 1/);
});
