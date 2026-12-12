import { inRanges, parseRanges, rangesProblem } from "#/shared/lib/ranges.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Course, contract, CourseOperations } from "#/entities/course/index.js";
import { dayLabel } from "#/shared/lib/dates.js";
import { database } from "#/shared/db/connection.js";
import { query } from "./stubs/query.mjs";
import { markDose, setCourseArchived, setDayNote } from "#/entities/course/index.js";
import { testDatabase } from "./stubs/database.mjs";
import { seedCourses, readCourses as storedCourses } from "./stubs/courses.mjs";
import { forFood } from "#/pages/food/lib/food.js";
import { MedsSheet } from "#/pages/meds/model/medsSheet.js";
import { courseList, next } from "#/pages/meds/lib/meds.js";

test("a mark goes round ☐ → ✅ → ❌ → ☐; a day's label in Russian", () => {
  assert.deepEqual(["☐", "✅", "❌"].map(next), ["✅", "❌", "☐"]);
  assert.equal(dayLabel("2026-11-08"), "8 ноя, вс");
  assert.equal(dayLabel("2027-02-04"), "4 фев, чт");
});

// a course record: made-up medicines, two days ticked, a stray key
const REC = {
  start: "2026-11-07",
  meds: [
    { name: "Аевит", code: "АЕ", dose: "1 таблетка", times: [], meal: "after", ranges: [{ from: 1, to: 2 }] },
    { name: "Магний 2 таблетки", code: "МГ", dose: "", times: ["morning", "evening"], meal: "before", ranges: [{ from: 1, to: 3 }] },
  ],
  notes: "",
  marks: {
    "2026-11-07": { "АЕ": "✅", "МГ☀️": "✅", "МГ🌙": "❌" },
    "2026-11-08": { "МГ☀️": "✅", "ХХ": "✅" },
  },
  dayNotes: { "2026-11-08": "сегодня" },
};

// Give the in-memory model the same mark and note rows that SQLite returns.
function asCourse(record, id) {
  const marks = Object.fromEntries(Object.entries(record.marks ?? {}).map(([date, day]) =>
    [date, Object.fromEntries(Object.entries(day).map(([key, mark]) => [key, { mark }]))]));
  const dayNotes = Object.fromEntries(Object.entries(record.dayNotes ?? {}).map(([date, note]) =>
    [date, { note }]));

  return new Course({ ...record, marks, dayNotes }, id);
}

test("a record's course: a column per medicine and time, a row per day, today's groups, counts", () => {
  assert.deepEqual(asCourse(REC).columns.map(c => c.key), ["АЕ", "МГ☀️", "МГ🌙"]);
  const d = new MedsSheet(asCourse(REC), "2026-11-08");

  assert.equal(d.rows.length, 3);
  assert.deepEqual(d.rows[2].marks.map(cell => cell?.mark), [undefined, "☐", "☐"]);   // Аевит's 2 days are over
  assert.deepEqual(d.rows[1].marks.map(cell => cell.mark), ["☐", "✅", "☐"]);
  assert.equal(d.rows[1].note, "сегодня");
  assert.deepEqual(d.rows.map(r => r.when), ["past", "today", "future"]);
  assert.deepEqual(d.columns[1], { key: "МГ☀️", code: "МА", time: "☀️", name: "Магний" });
  // the stray ХХ isn't counted
  assert.deepEqual([d.day, d.days, d.taken, d.due], [2, 3, 3, 6]);
  assert.deepEqual(d.today.map(g => g.label), ["☀️ утро", "🌙 на ночь", "в любое время"]);
  assert.deepEqual(d.today[0].items, [{ col: 1, key: "МГ☀️", name: "Магний", mark: "✅" }]);
  // before and after the course
  assert.deepEqual([new MedsSheet(asCourse(REC), "2026-11-01").day, new MedsSheet(asCourse(REC), "2026-11-01").today], [0, null]);
  assert.deepEqual([new MedsSheet(asCourse(REC), "2026-11-20").day, new MedsSheet(asCourse(REC), "2026-11-20").today], [4, null]);
});

test("course operations clear an empty mark, day or note and preserve other entries", async t => {
  await testDatabase(t);
  await seedCourses({ 1: REC });
  const course = async () => (await storedCourses())[1];
  const [loaded] = await CourseOperations.index();
  const copy = structuredClone(REC);
  const untouched = () => database.read(db => ({
    medicines: query(db, "SELECT * FROM course_medicines WHERE course_id=1 ORDER BY position"),
    marks: query(db, "SELECT * FROM course_marks WHERE date='2026-11-07' ORDER BY id"),
  }));
  const savedRows = await untouched();

  await markDose(1, "2026-11-08", "МГ☀️", "☐", loaded.marks["2026-11-08"]["МГ☀️"]);
  assert.deepEqual((await course()).marks["2026-11-08"], { "ХХ": "✅" });
  const added = await markDose(1, "2026-11-09", "МГ☀️", "✅");
  assert.deepEqual((await course()).marks["2026-11-09"], { "МГ☀️": "✅" });
  await markDose(1, "2026-11-09", "МГ☀️", "☐", added);
  assert.equal("2026-11-09" in (await course()).marks, false);
  await setDayNote(1, "2026-11-08", "  ", loaded.dayNotes["2026-11-08"].id);
  assert.equal("2026-11-08" in (await course()).dayNotes, false);
  await setDayNote(1, "2026-11-09", " тошнило ");
  assert.equal((await course()).dayNotes["2026-11-09"], "тошнило");
  await setCourseArchived(1, true);
  assert.deepEqual(await untouched(), savedRows);
  assert.deepEqual(REC, copy);
});

test("intake: the Приём lines by time of day and meal, the doses", () => {
  assert.deepEqual(new MedsSheet(asCourse(REC), "2026-11-08").intake, [
    "☀️ утро, перед едой: Магний 2 таблетки",
    "🌙 на ночь, перед едой: Магний 2 таблетки",
    "в любое время, после еды: Аевит 1 таблетка",
  ]);
});

test("time checkboxes: every selected time is one dose; none is one unrestricted dose", () => {
  const cases = [
    [{}, ["ТЕ"]],
    [{ morning: true }, ["ТЕ☀️"]],
    [{ day: true }, ["ТЕ🌤"]],
    [{ evening: true }, ["ТЕ🌙"]],
    [{ morning: true, day: true }, ["ТЕ☀️", "ТЕ🌤"]],
    [{ morning: true, evening: true }, ["ТЕ☀️", "ТЕ🌙"]],
    [{ day: true, evening: true }, ["ТЕ🌤", "ТЕ🌙"]],
    [{ morning: true, day: true, evening: true }, ["ТЕ☀️", "ТЕ🌤", "ТЕ🌙"]],
  ];

  for (const [checked, keys] of cases) {
    const { value } = contract.course({ meds: [{ name: "Тест", ranges: "1", ...checked }] });
    const rec = contract.courseOf(value, "2026-11-13");
    const data = new MedsSheet(new Course(rec), "2026-11-13");

    assert.deepEqual(data.columns.map(c => c.key), keys);
    assert.equal(data.due, keys.length);
    assert.equal(data.today.flatMap(g => g.items).length, keys.length);
    assert.equal(data.intake.length, keys.length);
  }
});

test("course times reopen as checkboxes and keep the existing mark keys after saving", () => {
  const values = contract.formValues(REC);

  assert.deepEqual([values.meds[0].morning, values.meds[0].day, values.meds[0].evening],
    [false, false, false]);
  assert.deepEqual([values.meds[1].morning, values.meds[1].day, values.meds[1].evening],
    [true, false, true]);
  const saved = contract.edited(REC, contract.course(values).value);

  assert.deepEqual(saved.meds.map(m => m.times), [[], ["morning", "evening"]]);
  const before = new MedsSheet(asCourse(REC), "2026-11-08");
  const after = new MedsSheet(asCourse(saved), "2026-11-08");
  for (const field of ["columns", "rows", "today", "day", "days", "taken", "due", "intake"])
    assert.deepEqual(after[field], before[field], field);
  const foodBefore = forFood(asCourse(REC, 1)), foodAfter = forFood(asCourse(saved, 1));
  for (const field of ["name", "meds", "taken"]) assert.deepEqual(foodAfter[field], foodBefore[field]);
  assert.deepEqual([foodAfter.course.start, foodAfter.course.days],
    [foodBefore.course.start, foodBefore.course.days]);
  assert.deepEqual(contract.formValues(saved), { ...values, meds: values.meds.map(({ days: _, ...m }, i) =>
    ({ ...m, times: saved.meds[i].times })) });
});

test("courseOf / edited: the window's values as a record, the marks kept through an edit", () => {
  assert.deepEqual(contract.courseOf(contract.course({ meds: [{ name: "Мастодинон 30 капель" }] }).value, "2026-11-10"), {
    start: "2026-11-10",
    meds: [{
      name: "Мастодинон 30 капель", code: "МА", dose: "", times: [], meal: "any",
      ranges: [{ from: 1, to: 90 }],
    }],
    notes: "", marks: {}, dayNotes: {},
  });
  const meds = contract.formValues(REC).meds.map(m => ({ ...m, dose: "3 капли" }));
  const rec = contract.edited(REC, contract.course({ meds, start: "", notes: "x" }).value);

  assert.deepEqual([rec.start, rec.notes, rec.meds[0].dose], ["2026-11-07", "x", "3 капли"]);
  assert.deepEqual([rec.marks, rec.dayNotes], [REC.marks, REC.dayNotes]);
});

test("courseOf / edited: a code per medicine, unique, kept through a rename", () => {
  const three = [{ name: "Мастодинон" }, { name: "Магний" }, { name: "Масло" }];
  const rec = contract.courseOf(contract.course({ meds: three }).value, "2026-11-08");

  assert.deepEqual(rec.meds.map(m => m.code), ["МА", "МГ", "МС"]);
  const again = contract.edited(rec, contract.course({ meds: [
    { name: "Магний цитрат", code: "МГ" }, { name: "Мастодинон", code: "МА" }, { name: "Мелатонин" },
  ] }).value);

  assert.deepEqual(again.meds.map(m => m.code), ["МГ", "МА", "МЕ"]);
});

test("forFood: the codes taken by day; courseList: running first, then the newest", () => {
  const food = forFood(asCourse(REC, 1));

  assert.deepEqual(food.taken.get("2026-11-07"), new Set(["АЕ", "МА"]));
  assert.deepEqual([food.course.id, food.name, food.course.days], [1, "Аевит, Магний", 3]);
  const list = courseList([
    asCourse(REC, 1), asCourse({ ...REC, start: "2026-11-09" }, 2),
    asCourse({ ...REC, start: "2026-10-01" }, 3),
  ], "2026-11-08");

  assert.deepEqual(list.map(c => c.id), [1, 2, 3]);
  assert.deepEqual(list.map(c => c.running), [true, false, false]);
  assert.deepEqual(list.map(c => c.label), ["7 ноя", "9 ноя", "1 окт"]);
  assert.equal(list[0].title, "Аевит, Магний · 7 ноя");
  // two courses that start one day: the name tells them apart
  const twin = courseList([
    asCourse(REC, 1), asCourse({ ...REC, meds: [REC.meds[0]] }, 2),
  ], "2026-11-08");

  assert.deepEqual(twin.map(c => c.label).sort(), ["7 ноя · Аевит", "7 ноя · Аевит, Магний"]);
});

test("renaming a medicine updates its labels while table and Food retain its marked history", async t => {
  const original = {
    start: "2026-11-13", notes: "", dayNotes: {},
    meds: [
      { name: "Новопассит", code: "НО", times: ["evening"], ranges: [{ from: 1, to: 2 }] },
      { name: "Валериана", code: "ВА", times: ["evening"], ranges: [{ from: 1, to: 2 }] },
    ],
    marks: { "2026-11-13": { "НО🌙": "✅", "ВА🌙": "❌" } },
  };
  const values = contract.formValues(original);
  values.meds[0].name = "Валериана форте";
  const renamed = contract.edited(original, contract.course(values).value);
  const data = new MedsSheet(asCourse(renamed), "2026-11-13");
  assert.deepEqual(data.columns.map(c => [c.key, c.code]), [["НО🌙", "ВА"], ["ВА🌙", "ВЛ"]]);
  assert.deepEqual(data.rows[0].marks.map(cell => cell.mark), ["✅", "❌"]);
  assert.deepEqual(renamed.marks, original.marks);
  const food = forFood(asCourse(renamed, 1));
  assert.deepEqual(food.meds.map(m => m.code), ["ВА", "ВЛ"]);
  assert.deepEqual(food.taken.get("2026-11-13"), new Set(["ВА"]));
  await testDatabase(t);
  await seedCourses({ 1: renamed });
  await markDose(1, "2026-11-14", data.columns[0].key, "✅");
  const toggled = (await storedCourses())[1];
  assert.equal(toggled.marks["2026-11-14"]["НО🌙"], "✅");
});

test("ranges: typed days read, sorted and merged; a gap is a gap; nothing readable: 1-90", () => {
  assert.deepEqual(parseRanges("45-60, 1-30; 70, 31"),
    [{ from: 1, to: 31 }, { from: 45, to: 60 }, { from: 70, to: 70 }]);
  assert.deepEqual(parseRanges("10-20, 15-25"), [{ from: 10, to: 25 }]);
  assert.deepEqual(parseRanges(""), [{ from: 1, to: 90 }]);
  assert.deepEqual(parseRanges([{ from: 1, to: 400 }, { from: 5, to: 6 }]), [{ from: 5, to: 6 }]);
  assert.deepEqual(parseRanges([{ from: 5, to: 6 }, { from: 1, to: 2 }]),
    [{ from: 1, to: 2 }, { from: 5, to: 6 }]);
  assert.equal(inRanges(parseRanges("1-30, 45-60"), 31), false);
  assert.equal(inRanges(parseRanges("1-30, 45-60"), 45), true);
});

test("ranges: the first part that isn't days 1-365 is the problem; the window names the medicine", () => {
  assert.equal(rangesProblem("1-30, 45-60"), null);
  assert.equal(rangesProblem(""), null);
  assert.equal(rangesProblem("1-3O"), "1-3O");
  assert.equal(rangesProblem("1-30, 5-3"), "5-3");
  assert.equal(rangesProblem("0-5"), "0-5");
  assert.equal(rangesProblem("1-100000"), "1-100000");
  assert.match(contract.course({ meds: [{ name: "Аевит", ranges: "1-30" }, { name: "Магний", ranges: "x" }] }).problem,
    /«Магний».*«x»/);
  assert.equal(contract.course({ meds: [{ name: "Аевит", ranges: "1-30" }] }).valid, true);
});

test("ranges: the grid is blank on the days a medicine is not taken; the course runs to the last", () => {
  const rec = contract.courseOf(contract.course({ meds: [{ name: "Тест", ranges: "1-2, 4-5" }] }).value, "2026-11-08");
  const data = new MedsSheet(new Course(rec), "2026-11-08");

  assert.deepEqual(data.rows.map(r => r.marks[0]?.mark), ["☐", "☐", undefined, "☐", "☐"]);
  assert.equal(data.days, 5);
  assert.deepEqual(rec.meds[0].ranges, [{ from: 1, to: 2 }, { from: 4, to: 5 }]);
  assert.equal(contract.formValues(rec).meds[0].ranges, "1-2, 4-5");
  assert.equal(data.due, 1);
  const food = forFood(new Course(rec, 1));

  assert.deepEqual([food.course.days, food.meds[0].days, food.meds[0].ranges.length], [5, 5, 2]);
});

test("ranges: a medicine with one range 1..N is shown as such in the window", () => {
  const old = { start: "2026-11-08", notes: "", marks: {}, dayNotes: {}, meds: [{ name: "Тест", code: "ТЕ", ranges: [{ from: 1, to: 3 }] }] };

  assert.equal(contract.formValues(old).meds[0].ranges, "1-3");
  assert.equal(new MedsSheet(new Course(old), "2026-11-08").days, 3);
});
