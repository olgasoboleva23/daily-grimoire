// Validate the task editor's record fields and the ordered variants it offers.
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./task.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";

export const archive = lines => check(schema.archive, lines);

export const difficultyOf = record =>
  record?.subtasks?.length ? "none" : record?.difficulty ?? null;

export const areaOf = record => record?.subtasks?.length ? null : record?.area ?? null;

export const hasRequiredFields = record => !!(record.subtasks?.length
  || (record.difficulty && record.area));

export const variantNames = text => text.split("\n").map(s => s.trim()).filter(Boolean);

export function variants(names, current_variant) {
  const queue = check(schema.queue, { variants: names, current_variant });

  if (!queue.valid) return queue;
  // Ajv indexes strings on an object. Prefixing also distinguishes duplicate "__proto__" names.
  const keys = names.map(name => "#" + name.toLowerCase());
  const distinct = check(schema.distinctNames, keys);

  if (!distinct.valid) return distinct;
  if (names.length && !schema.selection(queue.value))
    return fail(tr("planning.tasks.chooseVariant"));
  return queue;
}

export function task(input, record) {
  const result = check(schema.task, input);

  if (!result.valid) return result;
  const updated = { ...record, ...result.value };

  result.value.difficulty = difficultyOf(updated);
  result.value.area = areaOf(updated);
  if (!("variants" in input)) return result;
  const queue = variants(input.variants, input.current_variant);

  return queue.valid ? ok({ ...result.value, ...queue.value }) : queue;
}
