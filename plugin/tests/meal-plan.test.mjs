import assert from "node:assert/strict";
import { test } from "node:test";
import { seedMarket, testDatabase } from "./stubs/database.mjs";
import { readLog, productMeal, dishMeal } from "./stubs/health.mjs";
import { MealPlanOperations as Plan, logEaten, removeEaten } from "#/entities/food-log/index.js";

const from = "2026-12-19", to = "2026-12-20";
const breakfast = 1, lunch = 2, dinner = 3, snack = 4;
const week = () => Plan.index({ from, to });
const tea = productMeal(1), soup = dishMeal(1);

async function setup(t) {
  const db = await testDatabase(t);

  await seedMarket({
    products: { 1: { name: "Tea", type: "food" } },
    dishes: { 1: { name: "Soup", ingredients: [] } },
  });
  return db;
}

test("eating, replacing and skipping affect just the serving linked to this day", async t => {
  await setup(t);
  const manual = await logEaten(from, tea);
  const id = await Plan.add(snack, from, tea);
  const [initial] = await week();

  assert.equal(initial.id, id);
  assert.equal(await Plan.status(initial, initial.days[0], "eaten"), true);
  const [eaten] = await week();
  const linked = eaten.days[0].record.meal_id;

  assert.notEqual(linked, manual);
  assert.equal(await Plan.status(initial, initial.days[0], "eaten"), false);
  assert.equal(await Plan.replace(eaten, soup), true);
  assert.deepEqual((await readLog(from, to))[from].eaten, [productMeal(1, manual), dishMeal(1, linked)]);
  const [replaced] = await week();

  await Plan.status(replaced, replaced.days[0], "skipped");
  assert.equal((await week())[0].days[0].status, "skipped");
  assert.deepEqual((await readLog(from, to))[from].eaten, [productMeal(1, manual)]);
});

test("diary deletion reopens a suggestion, failed save changes neither view", async t => {
  const { io } = await setup(t);

  await Plan.add(lunch, from, soup);
  const [card] = await week();

  io.failing = 1;
  await assert.rejects(Plan.status(card, card.days[0], "eaten"), /disk/);
  assert.deepEqual(await readLog(from, to), {});
  assert.equal((await week())[0].days[0].status, "planned");
  await Plan.status(card, card.days[0], "eaten");
  await removeEaten(from, (await week())[0].days[0].record.meal_id);
  assert.equal((await week())[0].days[0].status, "planned");
});

test("resize across Sunday, confirm overlaps, split on clearing, copy only visible days", async t => {
  await setup(t);
  const monday = "2026-12-21";
  const next = () => Plan.index({ from: monday, to: "2026-12-27" });

  await Plan.add(breakfast, from, tea);
  await Plan.add(breakfast, monday, soup);
  const [other] = await next();

  await Plan.resize(other, "2026-12-23");
  const [card] = await week();

  assert.equal(await Plan.resize(card, monday), false);
  assert.equal(await Plan.resize(card, monday, await next()), true);
  const [long, tail] = await next();

  assert.equal(long.id, card.id);
  assert.equal(long.days.length, 3);
  assert.equal(tail.from, "2026-12-22");
  assert.equal(tail.to, "2026-12-23");
  await Plan.status(long, long.days[0], "eaten");
  assert.equal(await Plan.clear(long, long.days[1]), false);
  const [fresh] = await week();

  await Plan.clear(fresh, fresh.days[1]);
  assert.equal((await next())[0].days[0].id, long.days[2].id);
  assert.equal(await Plan.copyWeek(monday, await next()), true);
  const copied = await next();

  assert.equal(copied.length, 1);
  assert.equal(copied[0].from, "2026-12-26");
  assert.equal(copied[0].days[0].status, "planned");
  assert.equal((await week())[0].days[0].status, "eaten");
});

test("link an existing cook, schedule preparation once and complete it separately from eating", async t => {
  const { CookingOperations } = await import("#/pages/food/operation/cooking.js");
  const { TaskOperations, useTaskStore } = await import("#/entities/task/index.js");
  const tasks = useTaskStore();

  await setup(t);
  await Plan.add(dinner, to, soup);
  const [plan] = await week();
  const existing = await TaskOperations.transaction(action => {
    action.setRecord(1, { name: "Cook" });
    action.setRecord(2, { name: "Defrost" });
    return action.insert({ date: to, task_id: 1 }, null, 1);
  });
  const requests = [{ plan, role: "cook", taskId: 1 }, { plan, role: "prepare", taskId: 2 }];
  const read = () => CookingOperations.index({ ids: [plan.days[0].id] });

  await CookingOperations.schedule(requests);
  await CookingOperations.schedule(requests);
  assert.deepEqual([...tasks.foodIds].sort(), [1, 2]);
  assert.equal(tasks.occurrences.length, 2);
  assert.equal(tasks.occurrences.find(o => o.taskId === 2).date, from);
  assert.equal((await read()).find(link => link.role === "cook").occurrence.id, existing);
  const undo = await TaskOperations.schedule(tasks.occurrences.find(o => o.id === existing), to, true);

  assert.equal((await read()).find(link => link.role === "cook").occurrence.completed_on, to);
  assert.equal(tasks.catalog.length, 2);
  assert.equal((await week())[0].days[0].status, "planned");
  assert.deepEqual(await readLog(from, to), {});
  await undo();
  assert.equal((await read()).find(link => link.role === "cook").occurrence.completed_on, null);
});

test("archiving and recreating Lunch keeps the old dates and diary links on their original ID", async t => {
  const { MealSlotOperations: Slots, MealSlot } = await import("#/entities/food-log/index.js");
  await setup(t);
  const initial = await Slots.index();
  const form = initial.map(s => ({ ...s, name: MealSlot.label(s) }));

  await Plan.add(lunch, from, soup);
  const [card] = await week();
  await Plan.status(card, card.days[0], "eaten");
  const [logged] = await week();

  const old = form.splice(1, 1)[0];
  old.is_archived = true;
  form.unshift({ name: " Lunch ", is_cooking_enabled: false, is_archived: false });
  form.push(old);
  assert.equal(await Slots.save(form, initial), true);
  assert.equal(await Slots.save(form, initial), false);
  const current = await Slots.index();
  const fresh = current[0];

  assert.notEqual(fresh.id, old.id);
  assert.equal(fresh.name, old.name);
  assert.equal(await Plan.add(old.id, to, soup), false);
  await Plan.add(fresh.id, from, tea);
  const [original, other] = await week();

  assert.equal(original.slotId, lunch);
  assert.equal(original.days[0].record.meal_id, logged.days[0].record.meal_id);
  assert.equal(other.slotId, fresh.id);
  assert.equal(await Plan.copyWeek("2026-12-21", []), true);
  const copied = await Plan.index({ from: "2026-12-21", to: "2026-12-27" });
  assert.deepEqual(copied.map(plan => plan.slotId), [fresh.id]);
});

test("Sunday's logged lunch can stretch through Wednesday with Monday skipped", async t => {
  await setup(t);
  const sunday = to, monday = "2026-12-21", wednesday = "2026-12-23";
  const next = () => Plan.index({ from: monday, to: wednesday });

  const id = await Plan.add(lunch, sunday, soup);
  const [initial] = await week();
  await Plan.status(initial, initial.days[0], "eaten");
  const [logged] = await week();
  const serving = logged.days[0].record.meal_id;

  await Plan.resize(logged, wednesday);
  const [extended] = await next();
  await Plan.status(extended, extended.days[1], "skipped");
  const [batch] = await next();

  assert.equal(batch.id, id);
  assert.deepEqual(batch.days.map(d => [d.date, d.status]), [
    [sunday, "eaten"], [monday, "skipped"], ["2026-12-22", "planned"], [wednesday, "planned"],
  ]);
  const history = await readLog(sunday, wednesday);
  assert.deepEqual(Object.keys(history), [sunday]);
  assert.deepEqual(history[sunday].eaten, [dishMeal(1, serving)]);
});
