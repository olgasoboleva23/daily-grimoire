// Check editable dish fields and shape ingredients for storage.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

const amount = v.pipe(v.nullish(v.string(), ""), v.trim());
const alternative = v.nullish(v.object({ item: v.nullish(v.string()), amount }));
const ingredient = v.pipe(v.object({
  item: v.pipe(v.string(), v.nonEmpty("choose a product")), amount,
  alt: v.nullish(v.array(alternative), []),
}), v.transform(({ item, amount, alt }) => {
  const replacements = alt.filter(a => a?.item);

  return replacements.length ? { item, amount, alt: replacements } : { item, amount };
}));
const fields = v.object({
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("enter the dish name")),
  type: v.pipe(v.optional(v.string(), ""), v.trim()),
  link: v.pipe(v.optional(v.string(), ""), v.check(isNoteLink, "Choose an existing Markdown note")),
  ingredients: v.pipe(v.array(ingredient), v.nonEmpty("choose an ingredient")),
});

export const dish = input => check(fields, input);
