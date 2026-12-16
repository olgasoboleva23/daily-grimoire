// Medication course writes and the course picker against an in-memory vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";
import { seedCourses, readCourses as storedCourses } from "./stubs/courses.mjs";
import {
  createCourse, CourseContract, markDose, Course, CourseOperations,
  saveCourse, setDayNote,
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

  assert.equal(typeof (await markDose(1, "2026-11-08", "АЕ", "✅")).id, "number");
  assert.equal((await storedCourses())[1].marks["2026-11-08"].АЕ, "✅");
  assert.deepEqual((await storedCourses())[1].meds, REC.meds);
  const [loaded] = await CourseOperations.index();
  await setDayNote(1, "2026-11-08", "", loaded.dayNotes["2026-11-08"].id);
  assert.equal("2026-11-08" in (await storedCourses())[1].dayNotes, false);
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
  await database.write(db => {
    db.run(`CREATE TRIGGER keep_course BEFORE UPDATE ON medication_courses
      BEGIN SELECT RAISE(ABORT, 'A dose change touched the course'); END;
      CREATE TRIGGER keep_medicine BEFORE UPDATE OF name, position, times, ranges ON course_medicines
      BEGIN SELECT RAISE(ABORT, 'A dose change touched the schedule'); END;`);
    return true;
  });
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const before = values;
  const meds = values.meds.map(m => m.code === "МГ" ? { ...m, dose: "1 таблетка" } : m);

  assert.equal(await saveCourse(1, { ...values, meds }, before), "saved");
  const c1 = (await storedCourses())[1];

  assert.equal(c1.meds[1].dose, "1 таблетка");
  assert.deepEqual([c1.marks, c1.dayNotes], [REC.marks, REC.dayNotes]);
});

test("duplicate medicine codes roll back creation and editing with the same notice", async t => {
  const { image } = await stored(t, { 1: REC });
  const original = image();
  const before = CourseContract.formValues((await CourseOperations.show(1)).record);
  const [first] = before.meds;
  const duplicate = { name: "Another medicine", code: first.code };

  Notice.last = "";
  assert.equal(await createCourse({ meds: [{ name: "Test", code: first.code }, duplicate] }), false);
  assert.match(Notice.last, /codes must be unique/);
  assert.equal(image(), original);

  Notice.last = "";
  assert.equal(await saveCourse(1, { ...before, meds: [first, duplicate] }, before), null);
  assert.match(Notice.last, /codes must be unique/);
  assert.equal(image(), original);
  assert.deepEqual(CourseContract.formValues((await CourseOperations.show(1)).record), before);
});

test("saveCourse reports a deleted course and leaves the file unchanged", async t => {
  await stored(t, { 1: REC, 2: REC });
  Notice.last = "";
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const before = values;
  const remaining = { 2: REC };
  await seedCourses(remaining);

  assert.equal(await saveCourse(1, values, before), "gone");
  assert.deepEqual(await storedCourses(), remaining);
  assert.equal(Notice.last, "✦ that course is gone");
});

test("saveCourse rejects a stale edit and keeps the newer dose", async t => {
  await stored(t, { 1: REC });
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const before = values;
  const newer = structuredClone(REC);
  newer.meds[1].dose = "новая доза";
  await seedCourses({ 1: newer });

  assert.equal(await saveCourse(1, { ...values, notes: "из старого окна" }, before), "changed");
  assert.deepEqual((await storedCourses())[1], newer);
  assert.match(Notice.last, /course changed meanwhile/);
});

test("saveCourse preserves marks and day notes added since reading the course", async t => {
  await stored(t, { 1: REC });
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const before = values;

  await markDose(1, "2026-11-08", "МГ🌙", "✅");
  const [loaded] = await CourseOperations.index();
  await setDayNote(1, "2026-11-08", "новая заметка дня", loaded.dayNotes["2026-11-08"].id);
  const next = { ...values, notes: "новая заметка курса" };
  assert.equal(await saveCourse(1, next, before), "saved");
  const saved = (await storedCourses())[1];

  assert.equal(saved.notes, "новая заметка курса");
  assert.equal(saved.marks["2026-11-08"]["МГ🌙"], "✅");
  assert.equal(saved.dayNotes["2026-11-08"], "новая заметка дня");
});

test("createCourse returns a new ID and writes the course with today's default start", async t => {
  await stored(t, { 1: REC });
  const values = { meds: [{ name: "Чай", morning: true, ranges: "1-3" }], notes: " Test " };
  const id = await createCourse(values);

  assert.equal(id, 2);
  const course = await Course.find(id);
  assert.deepEqual(course, { id, start: "2026-11-08", notes: "Test", is_archived: false });
  const { record: saved } = await CourseOperations.show(id);
  assert.deepEqual(saved.meds[0].times, ["morning"]);
  assert.deepEqual(saved.meds[0].ranges, [{ from: 1, to: 3 }]);
  assert.deepEqual((await storedCourses())[1], REC);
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

for (const [label, action] of [
  ["unknown mark", () => markDose(1, REC.start, "АЕ", "?")],
  ["missing dose column", () => markDose(1, REC.start, "old", "✅")],
  ["date outside the course", () => markDose(1, "2026-11-10", "АЕ", "✅")],
  ["day note outside the course", () => setDayNote(1, "2026-11-06", "text")],
  ["nonexistent calendar date", () => setDayNote(1, "2026-11-07a", "text")],
  ["invalid new course", () => createCourse({ meds: [{ name: "Test", ranges: "x" }] })],
  ["invalid course edit", async () => saveCourse(1, { meds: [{ name: "Test", ranges: "x" }] },
    CourseContract.formValues((await CourseOperations.show(1)).record))],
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

test("mark row identity survives updates, collisions and stale clicks after a replacement", async t => {
  const { io, image } = await stored(t, { 1: REC });
  const date = "2026-11-08", key = "АЕ";
  const [created, collision] = await Promise.all([
    markDose(1, date, key, "✅"), markDose(1, date, key, "❌"),
  ]);
  assert.ok(Number.isInteger(created.id));
  assert.deepEqual(collision, created);
  const [course] = await CourseOperations.index();
  assert.deepEqual(course.marks[date][key], created);
  const updated = await markDose(1, date, key, "❌", created);
  assert.deepEqual(updated, { id: created.id, mark: "❌" });
  assert.equal(await markDose(1, date, key, "☐", created), false);
  assert.deepEqual(await markDose(1, date, key, "☐", updated), { id: null, mark: "☐" });
  const replacement = await markDose(1, date, key, "✅");
  assert.notEqual(replacement.id, created.id);
  assert.equal(await markDose(1, date, key, "❌", created), false);
  const before = image();
  io.failing = 1;
  await assert.rejects(markDose(1, date, key, "❌", replacement), /disk/);
  assert.equal(image(), before);
  assert.deepEqual((await CourseOperations.index())[0].marks[date][key], replacement);
});

test("editing a course reorders the same medicine rows and assigns an ID to an added medicine", async t => {
  await stored(t, { 1: REC });
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const [first, second] = values.meds;
  assert.equal(await saveCourse(1, { ...values, meds: [second, { name: "Чай" }, first] }, values), "saved");
  const { meds } = (await CourseOperations.show(1)).record;
  assert.deepEqual(meds.map(m => m.id), [second.id, Math.max(first.id, second.id) + 1, first.id]);
  assert.equal(meds[1].name, "Чай");
  assert.deepEqual((await storedCourses())[1].marks, REC.marks);
});
