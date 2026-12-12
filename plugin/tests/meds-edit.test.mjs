// Medication course writes and the course picker against an in-memory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./stubs/database.mjs";
import { seedCourses, readCourses } from "./stubs/health.mjs";
import { loadMeds } from "#/pages/meds/ui/index.vue";
import {
  createCourse, contract, markDose, readCourse, saveCourse, setDayNote,
} from "#/entities/course/index.js";
import { pickCourse } from "#/pages/meds/index.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { DATABASE } from "#/shared/config/index.js";
import { Notice } from "obsidian";

globalThis.window ??= {};
window.moment = () => ({ format: () => "2026-11-08" });

// a course as a record (made-up medicines), as in course.test.mjs
const REC = {
  start: "2026-11-07",
  meds: [
    { name: "Аевит", code: "АЕ", dose: "1 таблетка", times: [],
      meal: "after", ranges: [{ from: 1, to: 2 }] },
    { name: "Магний 2 таблетки", code: "МГ", dose: "", times: ["morning", "evening"],
      meal: "before", ranges: [{ from: 1, to: 3 }] },
  ],
  notes: "",
  marks: {
    "2026-11-07": { "АЕ": "✅", "МГ☀️": "✅", "МГ🌙": "❌" },
    "2026-11-08": { "МГ☀️": "✅" },
  },
  dayNotes: { "2026-11-08": "сегодня" },
};
async function stored(t, records) {
  const db = await testDatabase(t);
  await seedCourses(records);
  return db;
}

test("markDose and setDayNote save the day's data and keep the medicines", async t => {
  await stored(t, { 1: REC });

  assert.equal(await markDose(1, "2026-11-08", "АЕ", "✅"), true);
  assert.equal((await readCourses())[1].marks["2026-11-08"].АЕ, "✅");
  assert.deepEqual((await readCourses())[1].meds, REC.meds);
  await setDayNote(1, "2026-11-08", "");
  assert.equal("2026-11-08" in (await readCourses())[1].dayNotes, false);
});

test("markDose: a corrupt replacement database rejects a write and leaves its bytes untouched", async t => {
  const { files } = await stored(t, { 1: REC });
  const broken = new Uint8Array([1, 2, 3]).buffer;
  files[DATABASE] = broken;

  await assert.rejects(markDose(1, "2026-11-08", "АЕ", "✅"));
  assert.equal(files[DATABASE], broken);
});

test("saveCourse updates the dose and keeps the recorded marks and day notes", async t => {
  await stored(t, { 1: REC });
  const values = contract.formValues(await readCourse(1));
  const before = values;
  const meds = values.meds.map(m => m.code === "МГ" ? { ...m, dose: "1 таблетка" } : m);

  assert.equal(await saveCourse(1, { ...values, meds }, before), "saved");
  const c1 = (await readCourses())[1];

  assert.equal(c1.meds[1].dose, "1 таблетка");
  assert.deepEqual([c1.marks, c1.dayNotes], [REC.marks, REC.dayNotes]);
});

test("saveCourse reports a deleted course and leaves the file unchanged", async t => {
  await stored(t, { 1: REC, 2: REC });
  Notice.last = "";
  const values = contract.formValues(await readCourse(1));
  const before = values;
  const remaining = { 2: REC };
  await seedCourses(remaining);

  assert.equal(await readCourse(1), null);
  assert.equal(await saveCourse(1, values, before), "gone");
  assert.deepEqual(await readCourses(), remaining);
  assert.equal(Notice.last, "✦ that course is gone");
});

test("saveCourse rejects a stale edit and keeps the newer dose", async t => {
  await stored(t, { 1: REC });
  const values = contract.formValues(await readCourse(1));
  const before = values;
  const newer = structuredClone(REC);
  newer.meds[1].dose = "новая доза";
  await seedCourses({ 1: newer });

  assert.equal(await saveCourse(1, { ...values, notes: "из старого окна" }, before), "changed");
  assert.deepEqual((await readCourses())[1], newer);
  assert.match(Notice.last, /course changed meanwhile/);
});

test("saveCourse preserves marks and day notes added since reading the course", async t => {
  await stored(t, { 1: REC });
  const values = contract.formValues(await readCourse(1));
  const before = values;

  await markDose(1, "2026-11-08", "МГ🌙", "✅");
  await setDayNote(1, "2026-11-08", "новая заметка дня");
  const next = { ...values, notes: "новая заметка курса" };
  assert.equal(await saveCourse(1, next, before), "saved");
  const saved = (await readCourses())[1];

  assert.equal(saved.notes, "новая заметка курса");
  assert.equal(saved.marks["2026-11-08"]["МГ🌙"], "✅");
  assert.equal(saved.dayNotes["2026-11-08"], "новая заметка дня");
});

test("createCourse returns a new ID and writes the course with today's default start", async t => {
  await stored(t, { 1: REC });
  const values = { meds: [{ name: "Чай", morning: true, ranges: "1-3" }], notes: " Test " };
  const id = await createCourse(values);

  assert.equal(id, 2);
  const saved = await readCourse(id);
  assert.equal(saved.start, "2026-11-08");
  assert.equal(saved.notes, "Test");
  assert.deepEqual(saved.meds[0].times, ["morning"]);
  assert.deepEqual(saved.meds[0].ranges, [{ from: 1, to: 3 }]);
  assert.deepEqual((await readCourses())[1], REC);
});

test("pickCourse opens the search only when there are several courses", async t => {
  await testDatabase(t);
  assert.equal(await pickCourse(), null);
  assert.equal(Notice.last, "✦ no medication course yet");
  let calls = 0;
  t.mock.method(Search, "pick", async (_app, title, choices) => {
    assert.equal(title, "Which course…");
    calls++;
    return choices("")[1];
  });

  await seedCourses({ 1: REC });
  assert.equal(await pickCourse(), 1);
  assert.equal(calls, 0);
  await seedCourses({ 1: REC, 2: { ...REC, start: "2026-10-01" } });
  assert.equal(await pickCourse(), 2);
  assert.equal(calls, 1);
});

test("loadMeds: no stored courses", async t => {
  await testDatabase(t);
  assert.deepEqual(await loadMeds(), { list: [], courses: {}, today: "2026-11-08" });
});

for (const [label, action] of [
  ["unknown mark", () => markDose(1, REC.start, "АЕ", "?")],
  ["missing dose column", () => markDose(1, REC.start, "old", "✅")],
  ["date outside the course", () => markDose(1, "2026-11-10", "АЕ", "✅")],
  ["day note outside the course", () => setDayNote(1, "2026-11-06", "text")],
  ["nonexistent calendar date", () => setDayNote(1, "2026-11-07a", "text")],
  ["invalid new course", () => createCourse({ meds: [{ name: "Test", ranges: "x" }] })],
  ["invalid course edit", () => saveCourse(1, { meds: [{ name: "Test", ranges: "x" }] },
    contract.formValues(REC))],
]) {
  test(`course operation refuses ${label} and preserves the database`, async t => {
    const { image } = await stored(t, { 1: REC });
    const before = image();
    Notice.last = "";
    assert.ok(!await action());
    assert.equal(image(), before);
    assert.ok(Notice.last);
  });
}
