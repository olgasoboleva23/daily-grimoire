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
    { name: "Магний 2 таблетки", code: "МА", dose: "", times: ["morning", "evening"],
      meal: "before", ranges: [{ from: 1, to: 3 }] },
  ],
  notes: "",
  marks: {
    "2026-11-07": { "АЕ": "✅", "МА☀️": "✅", "МА🌙": "❌" },
    "2026-11-08": { "МА☀️": "✅" },
  },
  dayNotes: { "2026-11-08": "сегодня" },
};
async function stored(t, records) {
  const db = await testDatabase(t);
  await seedCourses(records);
  return db;
}

async function doseId(date, time) {
  const [course] = await CourseOperations.index();
  return course.doses.find(d => d.date === date && d.daytime === time).id;
}

test("markDose and setDayNote save the day's data and keep the medicines", async t => {
  await stored(t, { 1: REC });

  assert.equal(typeof (await markDose(await doseId("2026-11-08", "any"), "✅")).id, "number");
  assert.equal((await storedCourses())[1].marks["2026-11-08"].АЕ, "✅");
  assert.deepEqual((await storedCourses())[1].meds, REC.meds);
  const [loaded] = await CourseOperations.index();
  await setDayNote(1, "2026-11-08", "", loaded.dayNotes["2026-11-08"].id);
  assert.equal("2026-11-08" in (await storedCourses())[1].dayNotes, false);
});

test("day note edits keep the ID and reject a stale edit after replacement", async t => {
  await stored(t, { 1: REC });
  const day = "2026-11-08";
  const { id } = (await CourseOperations.show(1)).dayNotes[day];

  assert.deepEqual(await setDayNote(1, day, "First", id), { id, note: "First" });
  await setDayNote(1, day, "", id);
  const replacement = await setDayNote(1, day, "Second");
  assert.equal(await setDayNote(1, day, "Old editor", id), false);
  assert.equal(await setDayNote(1, day, "Old blank cell"), false);
  assert.deepEqual((await CourseOperations.show(1)).dayNotes[day], { id: replacement.id, note: "Second" });
});

test("markDose: a corrupt replacement database rejects a write and leaves its bytes untouched", async t => {
  const { files } = await stored(t, { 1: REC });
  const broken = new Uint8Array([1, 2, 3]).buffer;
  files[DATABASE] = broken;

  await assert.rejects(markDose(await doseId("2026-11-08", "any"), "✅"));
  assert.equal(files[DATABASE], broken);
});

test("saveCourse updates the dose and keeps the recorded marks and day notes", async t => {
  await stored(t, { 1: REC });
  await database.write(db => {
    db.run(`CREATE TRIGGER keep_course BEFORE UPDATE ON medication_courses
      BEGIN SELECT RAISE(ABORT, 'A dose change touched the course'); END;
      CREATE TRIGGER keep_medicine BEFORE UPDATE OF name, position ON course_medicines
      BEGIN SELECT RAISE(ABORT, 'A dose change touched the schedule'); END;`);
    return true;
  });
  const values = CourseContract.formValues((await CourseOperations.show(1)).record);
  const before = values;
  const meds = values.meds.map((m, i) => i === 1 ? { ...m, dose: "1 таблетка" } : m);

  assert.equal(await saveCourse(1, { ...values, meds }, before), "saved");
  const c1 = (await storedCourses())[1];

  assert.equal(c1.meds[1].dose, "1 таблетка");
  assert.deepEqual([c1.marks, c1.dayNotes], [REC.marks, REC.dayNotes]);
});

test("medicines with identical names get separate schedules and independently editable doses", async t => {
  await testDatabase(t);
  const meds = Array.from({ length: 12 }, () => ({ name: "Tea", ranges: "1" }));
  await createCourse({ meds });
  const [course] = await CourseOperations.index();
  assert.equal(new Set(course.columns.map(c => c.code)).size, 12);
  await markDose(course.doses[10].id, "✅");
  const [updated] = await CourseOperations.index();
  assert.deepEqual(updated.doses.filter(d => d.mark).map(d => d.id), [course.doses[10].id]);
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

  await markDose(await doseId("2026-11-08", "evening"), "✅");
  const [loaded] = await CourseOperations.index();
  await setDayNote(1, "2026-11-08", "новая заметка дня", loaded.dayNotes["2026-11-08"].id);
  const next = { ...values, notes: "новая заметка курса" };
  assert.equal(await saveCourse(1, next, before), "saved");
  const saved = (await storedCourses())[1];

  assert.equal(saved.notes, "новая заметка курса");
  assert.equal(saved.marks["2026-11-08"]["МА🌙"], "✅");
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
  assert.equal(saved.notes, "Test");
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
  ["unknown mark", () => markDose(1, "?")],
  ["missing dose", () => markDose(999, "✅")],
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

test("a dose keeps its ID after clearing and rejects stale marks and failed saves", async t => {
  const { io, image } = await stored(t, { 1: REC });
  const id = await doseId("2026-11-08", "any");
  const [created, collision] = await Promise.all([markDose(id, "✅"), markDose(id, "❌")]);
  assert.deepEqual(created, { id, mark: "✅" });
  assert.equal(collision, false);
  assert.deepEqual(await markDose(id, "❌", "✅"), { id, mark: "❌" });
  assert.equal(await markDose(id, "☐", "✅"), false);
  assert.deepEqual(await markDose(id, "☐", "❌"), { id, mark: "☐" });
  assert.deepEqual(await markDose(id, "✅"), created);
  const before = image();
  io.failing = 1;
  await assert.rejects(markDose(id, "❌", "✅"), /disk/);
  assert.equal(image(), before);
  assert.equal((await CourseOperations.index())[0].doses.find(d => d.id === id).mark, "✅");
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

test("moving a course keeps shared IDs, archived history and notes outside the new range", async t => {
  await stored(t, { 1: REC });
  const before = CourseContract.formValues((await CourseOperations.show(1)).record);
  const [first, second] = before.meds;
  const [original] = await CourseOperations.index();
  const shared = original.doses.find(d => d.date === "2026-11-09" && d.daytime === "morning");
  const former = original.doses.find(d => d.daytime === "any" && d.mark);
  const next = { ...before, start: "2026-11-09", meds: [
    { ...second, evening: false, ranges: "1-2, 4", dose: "new dose" },
  ] };
  assert.equal(await saveCourse(1, next, before), "saved");
  const [current] = await CourseOperations.index();
  assert.deepEqual(current.record.archivedMeds.map(m => m.id), [first.id]);
  assert.deepEqual(current.doses.filter(d => d.scheduled).map(d => d.date),
    ["2026-11-09", "2026-11-10", "2026-11-12"]);
  assert.deepEqual(current.doses.find(d => d.id === shared.id), shared);
  assert.deepEqual(current.doses.filter(d => !d.scheduled),
    original.doses.filter(d => d.mark).map(d => ({ ...d, scheduled: false })));
  assert.equal(current.meds[0].dose, "new dose");
  assert.deepEqual(CourseContract.formValues(current.record), next);
  assert.equal(current.dayNotes["2026-11-08"].note, "сегодня");
  assert.equal(current.days, 4);
  await markDose(former.id, "❌", "✅");
  await markDose(former.id, "☐", "❌");
  const [cleared] = await CourseOperations.index();
  assert.equal(cleared.doses.length, current.doses.length - 1);
  assert.equal(await markDose(former.id, "✅"), false);
});

test("shortening and restoring a schedule reuses marked doses and replaces only open slots", async t => {
  await stored(t, { 1: REC });
  const before = CourseContract.formValues((await CourseOperations.show(1)).record);
  const [original] = await CourseOperations.index();
  const edit = { ...before, meds: [before.meds[0], { ...before.meds[1], ranges: "2" }] };
  assert.equal(await saveCourse(1, edit, before), "saved");
  const [narrow] = await CourseOperations.index();
  assert.equal(narrow.doses.filter(d => d.scheduled).length, 4);
  assert.equal(narrow.doses.filter(d => !d.scheduled).length, 2);
  assert.equal(await saveCourse(1, before, edit), "saved");
  const [restored] = await CourseOperations.index();
  assert.deepEqual(restored.doses.filter(d => d.mark), original.doses.filter(d => d.mark));
  assert.equal(restored.doses.length, original.doses.length);
  assert.ok(restored.doses.every(d => d.scheduled));
});

test("removing an unmarked medicine deletes its schedule and doses, and a failed save rolls back", async t => {
  const { io, image } = await testDatabase(t);
  await createCourse({ meds: [{ name: "A", ranges: "1" }, { name: "B", ranges: "1-2" }] });
  const before = CourseContract.formValues((await CourseOperations.show(1)).record);
  const next = { ...before, notes: "new", meds: [before.meds[1]] };
  const bytes = image();
  io.failing = 1;
  await assert.rejects(saveCourse(1, next, before), /disk/);
  assert.equal(image(), bytes);
  assert.equal(await saveCourse(1, next, before), "saved");
  const [course] = await CourseOperations.index();
  assert.equal(course.doses.length, 2);
  assert.deepEqual(course.record.archivedMeds, []);
  assert.equal(course.meds[0].name, "B");
  assert.equal(course.record.notes, "new");
});
