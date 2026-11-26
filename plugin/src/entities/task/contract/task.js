// Validate the task editor's record fields and the ordered variants it offers.
import * as v from "valibot";
import { check, ok } from "#/shared/lib/check.js";

const field = v.nullish(v.string(), null);
const variantList = v.array(v.pipe(v.string(),
  v.check(s => !!s.trim(), "Variant names must be non-empty text")));
const queue = v.object({ variants: variantList, currVariant: v.nullish(v.string()) });
const variantsSchema = v.pipe(queue,
  v.check(({ variants }) => new Set(variants.map(s => s.toLowerCase())).size === variants.length,
    "Each variant needs a different name"),
  v.check(({ variants, currVariant }) => !variants.length || variants.includes(currVariant),
    "Choose the next variant"));
const taskSchema = v.object({
  difficulty: field, area: field, daytime: field, sticker: field,
});

export const variantNames = text => text.split("\n").map(s => s.trim()).filter(Boolean);

export const variants = (variants, currVariant) => check(variantsSchema, { variants, currVariant });

export function task(input) {
  const result = check(taskSchema, input);

  if (!result.valid || !("variants" in input)) return result;
  const queue = variants(input.variants, input.currVariant);

  return queue.valid ? ok({ ...result.value, ...queue.value }) : queue;
}
