// Course inputs are normalized without side effects before an operation changes storage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { Course } from "#/entities/course/model/course.js";
import * as contract from "#/entities/course/contract/course.js";

const record = { start: "2026-11-01", meds: [{ name: "Example", code: "EX",
  times: ["morning"], ranges: [{ from: 1, to: 3 }] }] };

test("course returns stored medicines and trimmed form fields", () => {
  const result = contract.course({ meds: [{ name: "Example", morning: true, ranges: "1-3" }],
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

  assert.deepEqual(contract.mark(model, mark), { valid: true, value: mark });
  assert.deepEqual(contract.dayNote(model, { date: mark.date, text: " note " }),
    { valid: true, value: { date: mark.date, text: "note" } });
  assert.equal(contract.mark(model, { ...mark, mark: "?" }).valid, false);
  assert.equal(contract.dayNote(model, { date: "2026-11-30", text: "note" }).valid, false);
  assert.equal(Notice.last, "untouched");
});
