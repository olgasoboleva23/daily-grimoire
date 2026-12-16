// Course inputs are normalized without side effects before an operation changes storage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { Course } from "#/entities/course/model/course.js";
import { CourseContract } from "#/entities/course/contract/course.js";

const record = { start: "2026-11-01", meds: [{ name: "Example", code: "EX",
  times: ["morning"], ranges: [{ from: 1, to: 3 }] }] };

test("course returns stored medicines and trimmed form fields", () => {
  const result = CourseContract.schedule({ meds: [{ name: "Example", morning: true, ranges: "1-3" }],
    start: " 2026-11-01 ", notes: " note " });

  assert.equal(result.valid, true);
  assert.deepEqual(result.value.meds[0].times, ["morning"]);
  assert.deepEqual(result.value.meds[0].ranges, [{ from: 1, to: 3 }]);
  assert.equal(result.value.start, "2026-11-01");
  assert.equal(result.value.notes, "note");
});

test("mark and dayNote return checked inputs and leave notification to the operation", () => {
  const model = new Course(record, "c1");
  const mark = { date: "2026-11-01", key: "EX☀️", mark: "✅" };
  Notice.last = "untouched";

  assert.deepEqual(CourseContract.markDose(model, mark), { valid: true, value: mark });
  assert.deepEqual(CourseContract.setDayNote(model, { date: mark.date, text: " note " }),
    { valid: true, value: { date: mark.date, text: "note" } });
  assert.equal(CourseContract.markDose(model, { ...mark, mark: "?" }).valid, false);
  assert.equal(CourseContract.setDayNote(model, { date: "2026-11-30", text: "note" }).valid, false);
  assert.equal(Notice.last, "untouched");
});

test("editing a schedule accepts each medicine ID once and only from the edited course", () => {
  const medicine = { ...record.meds[0], id: 7 };
  const original = { ...record, meds: [medicine] };
  const values = CourseContract.formValues(original);
  const [row] = values.meds;

  assert.equal(CourseContract.update(values, original).value.meds[0].id, 7);
  assert.equal(CourseContract.update({ meds: [row, row] }, original).valid, false);
  assert.equal(CourseContract.update({ meds: [{ ...row, id: 8 }] }, original).valid, false);
  assert.deepEqual(values.meds, [row]);
});

test("a schedule needs a valid date and unambiguous medicine codes", () => {
  const meds = [{ name: "First", code: "A" }, { name: "Second", code: "A" }];
  assert.equal(CourseContract.schedule({ meds }).valid, false);
  assert.equal(CourseContract.schedule({ meds: meds.slice(0, 1), start: "2026-02-29" }).valid, false);
  assert.equal(CourseContract.schedule({ meds: meds.slice(0, 1), start: "2028-02-29" }).valid, true);
});
