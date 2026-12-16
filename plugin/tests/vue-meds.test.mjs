import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { DATABASE } from "#/shared/config/index.js";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";
import { seedCourses, readCourses } from "./stubs/courses.mjs";

let mount, MedsPage, UiTable, testWindows, Notice;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-08" });
  ({ mount } = await import("@vue/test-utils"));
  ({ default: MedsPage } = await import("#/pages/meds/ui/index.vue"));
  UiTable = (await import("#/shared/ui/UiTable/index.vue")).default;
  ({ testWindows } = await import("./stubs/windows.mjs"));
  ({ Notice } = await import("obsidian"));
});

// two made-up courses: c1 running (today is its day 2 of 3), c2 over
const C1 = {
  start: "2026-11-07",
  meds: [
    { name: "Аевит", code: "АЕ", dose: "1 таблетка", times: [], meal: "after", ranges: [{ from: 1, to: 2 }] },
    { name: "Магний 2 таблетки", code: "МА", dose: "", times: ["morning", "evening"], meal: "before", ranges: [{ from: 1, to: 3 }] },
  ],
  notes: "После еды\nЗапивать водой",
  marks: {
    "2026-11-07": { "АЕ": "✅", "МА☀️": "✅", "МА🌙": "❌" },
    "2026-11-08": { "МА☀️": "✅" },
  },
  dayNotes: { "2026-11-08": "сегодня" },
};
const C2 = {
  start: "2026-10-01",
  meds: [{ name: "Цинк", code: "ЦИ", dose: "", times: [], meal: "any", ranges: [{ from: 1, to: 2 }] }],
  notes: "", marks: { "2026-10-01": { "ЦИ": "✅" } }, dayNotes: {},
};
const tick = () => new Promise(r => setTimeout(r));

// the page over the seeded courses, as its block draws it
async function page(t, recs = { 2: C2, 1: C1 }) {
  const stub = await testDatabase(t);
  await seedCourses(recs);
  const w = mount(MedsPage);
  t.after(() => w.unmount());
  return { ...stub, w };
}

test("MedsPage: a tab per course in one row, the running one first and shown", async t => {
  const { w } = await page(t);
  const tabs = w.findAll(".ui-tabs__tab");

  assert.ok(w.find(".ui-tabs").classes("ui-tabs--scroll"));
  assert.deepEqual(tabs.map(t => t.text()), ["Nov 7", "Oct 1"]);
  assert.equal(tabs[0].attributes("data-tip"), "ui-tooltip");
  assert.ok(tabs[0].classes("ui-tabs__tab--on"));
  assert.equal(w.find(".ui-meds__sum").text().replace(/\s+/g, " "),
    "day 2 of 3 · taken 3 of 6");
  await tabs[1].trigger("click");
  assert.equal(w.find(".ui-meds__sum").text().replace(/\s+/g, " "),
    "day 3 of 2 · taken 1 of 2");
});

test("MedsCourse: Приём, Заметки when there are notes, the counts, chips, grid and legend", async t => {
  const { w } = await page(t);

  assert.deepEqual(w.findAll(".ui-meds__intake").map(e => e.text()),
    ["☀️ morning, before meals: Магний 2 таблетки", "🌙 bedtime, before meals: Магний 2 таблетки",
      "any time, after meals: Аевит 1 таблетка"]);
  assert.ok(w.findAll(".ui-card__title-inner").map(e => e.text()).includes("Notes"));
  assert.equal(w.find(".ui-meds__notes").element.textContent, C1.notes);
  assert.deepEqual(w.findAll(".ui-meds__chip").map(c => [c.text(), c.attributes("data-mark")]),
    [["Магний", "✅"], ["Магний", "☐"], ["Аевит", "☐"]]);
  assert.equal(w.findAll(".ui-table__row").length, 3);
  assert.deepEqual(w.findAll(".ui-meds__legend")[0].findAll("span")
    .map(e => e.text().replace(/\s+/g, " ")), ["АЕ Аевит", "МА Магний", "☀️ morning", "🌙 bedtime"]);
  assert.equal(w.findAll(".ui-meds__row--today").length, 1);
  assert.equal(w.findAll(".ui-meds__tick").length, 8);   // Аевит's last day is blank
  assert.equal(w.find(".ui-meds__row--past .ui-meds__tick").classes("ui-check--on"), true);
  await w.findAll(".ui-tabs__tab")[1].trigger("click");
  assert.ok(!w.findAll(".ui-card__title-inner").map(e => e.text()).includes("Notes"));
});

test("MedsCourse: a tick or a chip goes round at once and writes its key; a note as typed", async t => {
  const { w } = await page(t);
  const todayTicks = w.find(".ui-meds__row--today").findAll(".ui-meds__tick");

  await todayTicks[0].trigger("click"); await tick();
  assert.equal(todayTicks[0].attributes("data-mark"), "✅");
  assert.equal((await readCourses())[1].marks["2026-11-08"]["АЕ"], "✅");
  assert.equal(w.findAll(".ui-meds__chip")[2].attributes("data-mark"), "✅");   // the chip follows
  // a chip: ✅ → ❌, the grid's cell follows
  await w.findAll(".ui-meds__chip")[0].trigger("click");
  assert.equal(w.findAll(".ui-meds__chip")[0].attributes("data-mark"), "❌");
  await tick();
  assert.equal((await readCourses())[1].marks["2026-11-08"]["МА☀️"], "❌");
  assert.equal(todayTicks[1].attributes("data-mark"), "❌");
  const input = w.find(".ui-meds__row--future .ui-meds__note-input");

  input.element.value = "забыла | поездка";
  await input.trigger("change"); await tick();
  assert.equal((await readCourses())[1].dayNotes["2026-11-09"], "забыла | поездка");
});

test("MedsCourse: a write that fails puts the mark and the note back, and says so", async t => {
  const { w, io } = await page(t);
  const error = console.error;
  const failOnce = () => { io.failing = 1; };

  console.error = () => {};
  failOnce();
  await w.find(".ui-meds__row--future .ui-meds__tick").trigger("click"); await tick(); await tick();
  assert.equal(w.find(".ui-meds__row--future .ui-meds__tick").attributes("data-mark"), "☐");
  assert.match(Notice.last, /^✦ Not saved/);
  failOnce();
  const input = w.find(".ui-meds__row--future .ui-meds__note-input");

  input.element.value = "забыла";
  await input.trigger("change"); await tick(); await tick();
  assert.equal(input.element.value, "");
  assert.equal(w.findComponent(UiTable).props("rows")[2].note, "");
  console.error = error;
});

test("MedsCourse: a course deleted meanwhile: the mark goes back, said", async t => {
  const { w, files, image } = await page(t);
  const before = image();
  await seedCourses({ 2: C2 });
  const replacement = image();
  files[DATABASE] = before;
  await database.refresh();
  await tick();
  files[DATABASE] = replacement;
  await w.find(".ui-meds__row--future .ui-meds__tick").trigger("click"); await tick(); await tick();
  assert.equal(w.get(".ui-tabs__tab--on").text(), "Oct 1");
  assert.equal(Notice.last, "✦ that course is gone");
});

test("MedsCourse: ✎ in the Курс card edits the course shown", async t => {
  const { w } = await page(t);
  const windows = testWindows();

  try {
    await w.findAll(".ui-tabs__tab")[1].trigger("click");
    const card = w.findAll(".ui-card").find(c => c.find(".ui-meds__sum").exists());

    await card.find(".ui-card__title .ui-card__add").trigger("click");
    const edit = await windows.next();

    assert.equal(edit.title, "✦ Edit medication course");
    assert.equal(edit.props.id, 2);
    await edit.close();
  } finally { windows.restore(); }
});

test("MedsPage: no courses yet says how to make one", async t => {
  const { w } = await page(t, {});

  assert.match(w.find(".ui-empty").text(), /New medication course/);
});

test("archive and restore a course through its card, including the last active course", async t => {
  const { w } = await page(t, { 1: C1, 2: { ...C2, archived: true } });
  const archive = w.get('.ui-card__title [aria-label="Archive course"]');
  assert.equal(archive.element.previousElementSibling.getAttribute("aria-label"), "edit course");
  assert.equal(archive.text(), "🗃️");
  await archive.trigger("click");
  await tick();
  assert.deepEqual((await readCourses())[1], { ...C1, archived: true });
  assert.equal(w.get('.ui-tabs__tab--on').text(), "Archive");
  await w.get('[data-tab="2"]').trigger("click");
  assert.equal(w.get(".ui-meds__tick").attributes("data-mark"), "✅");
  const restore = w.get('.ui-card__title [aria-label="Restore from archive"]');
  assert.equal(restore.text(), "↩️");
  await restore.trigger("click");
  await tick();
  await w.get('[data-tab="2"]').trigger("click");
  assert.equal(w.get('.ui-card__title [aria-label="Archive course"]').text(), "🗃️");
  const { Course } = await import("#/entities/course/index.js");
  assert.equal((await Course.find(2)).is_archived, false);
  assert.deepEqual((await readCourses())[2], C2);
});

test("MedsCourse checks a stale dose against the saved course and restores its cell", async t => {
  const { w, files, image } = await page(t);
  const before = image();
  const narrowed = { ...C1, meds: [C1.meds[1]], marks: {
    "2026-11-07": { "МА☀️": "✅", "МА🌙": "❌" }, "2026-11-08": { "МА☀️": "✅" },
  } };
  const latest = { 1: narrowed, 2: C2 };
  await seedCourses(latest);
  const replacement = image();
  files[DATABASE] = before;
  await database.refresh();
  await tick();
  files[DATABASE] = replacement;
  const cell = w.find(".ui-meds__row--today .ui-meds__tick");

  await cell.trigger("click");
  await tick();
  assert.equal(w.get(".ui-meds__row--today .ui-meds__tick").attributes("data-mark"), "✅");
  assert.deepEqual(await readCourses(), latest);
  assert.equal(Notice.last, "✦ that dose is no longer in the course");
});

test("rapid clicks through the chip and grid keep and then clear the inserted mark by ID", async t => {
  const { w } = await page(t);
  const chip = w.findAll(".ui-meds__chip")[2];
  const cell = w.get(".ui-meds__row--today .ui-meds__tick");
  chip.element.click();
  cell.element.click();
  await tick();
  assert.equal(cell.attributes("data-mark"), "❌");
  assert.equal((await readCourses())[1].marks["2026-11-08"]["АЕ"], "❌");
  await chip.trigger("click");
  await tick();
  assert.equal(cell.attributes("data-mark"), "☐");
  assert.equal((await readCourses())[1].marks["2026-11-08"]["АЕ"], undefined);
});

test("Medication and Food share one course read when a dose changes", async t => {
  const { w } = await page(t);
  const { Course } = await import("#/entities/course/index.js");
  const { default: Food, loadFood } = await import("#/pages/food/ui/Diary.vue");
  const read = t.mock.method(Course, "all");
  const food = mount(Food, { props: { state: { data: await loadFood() } } });
  t.after(() => food.unmount());
  await tick();

  const dose = () => food.get('.ui-food__row--today [aria-label^="Аевит"]');
  assert.equal(dose().attributes("aria-label"), "Аевит: not taken");
  await w.get(".ui-meds__row--today .ui-meds__tick").trigger("click");
  await tick();
  assert.equal(dose().attributes("aria-label"), "Аевит");
  assert.equal(dose().classes().includes("ui-food__med--not"), false);
  assert.equal(read.mock.callCount(), 1);
});
