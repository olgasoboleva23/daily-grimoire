// A record wrapper keeps its external ID and serializes the original stored value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reactive } from "vue";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { Course } from "#/entities/course/model/course.js";
import { CourseMedicine } from "#/entities/course/model/courseMedicine.js";
import { Dish } from "#/entities/dish/model/dish.js";
import { Task } from "#/entities/task/model/task.js";
import { MarketItem } from "#/entities/product/model/marketItem.js";

test("RecordModel exposes the same plain record and its external ID", () => {
  const stored = { name: "Example", marks: {} };
  const item = new RecordModel(stored, "c1");

  assert.equal(item.id, "c1");
  assert.equal(item.record, stored);
  assert.equal(item.toJSON(), stored);
  assert.equal(JSON.stringify(item), JSON.stringify(stored));
});

test("record readers and serialization work inside a Vue reactive view", () => {
  const stored = { name: "Example" };
  const model = new RecordModel(stored, "c1");
  const item = reactive({ data: { model } }).data.model;

  assert.equal(item, model);

  assert.equal(item.id, "c1");
  assert.equal(item.record.name, "Example");
  assert.equal(JSON.stringify(item), JSON.stringify(stored));
});

for (const [label, wrap] of [
  ["course", rec => new Course(rec, "c1")],
  ["medicine", rec => new CourseMedicine(rec, "EX")],
  ["dish", rec => new Dish(rec, "d1", new Map())],
  ["task", rec => new Task("- [ ] t1", null, rec)],
  ["market item", rec => new MarketItem(rec, "l1")],
]) {
  test(`${label} serializes the stored record, independently of its display fields`, () => {
    const stored = { name: "Example", ingredients: [], extra: { kept: true } };
    const item = wrap(stored);

    assert.ok(item instanceof RecordModel);
    assert.equal(item.record, stored);
    assert.equal(JSON.stringify(item), JSON.stringify(stored));
    assert.ok(item.id);
  });
}
