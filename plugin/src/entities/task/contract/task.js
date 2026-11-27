// Validate the task editor's record fields and the ordered variants it offers.
import * as schema from "./task.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";

export const variantNames = text => text.split("\n").map(s => s.trim()).filter(Boolean);

export function variants(names, currVariant) {
  const queue = check(schema.queue, { variants: names, currVariant });

  if (!queue.valid) return queue;
  // Ajv indexes strings on an object. Prefixing also distinguishes duplicate "__proto__" names.
  const keys = names.map(name => "#" + name.toLowerCase());
  const distinct = check(schema.distinctNames, keys);

  if (!distinct.valid) return distinct;
  if (names.length && !schema.selection(queue.value)) return fail("Choose the next variant");
  return ok({ variants: [...names], currVariant });
}

export function task(input) {
  const result = check(schema.task, input);

  if (!result.valid) return result;
  const { difficulty = null, area = null, daytime = null, sticker = null } = input;
  const fields = { difficulty, area, daytime, sticker };

  if (!("variants" in input)) return ok(fields);
  const queue = variants(input.variants, input.currVariant);

  return queue.valid ? ok({ ...fields, ...queue.value }) : queue;
}
