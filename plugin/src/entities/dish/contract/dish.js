// Check editable dish fields and shape ingredients for storage.
import * as schema from "./dish.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

function portion({ item, amount }) {
  return { item, amount: amount?.trim() ?? "" };
}

function ingredient(line) {
  const result = portion(line);
  const alt = line.alt?.filter(a => a?.item).map(portion);

  if (alt?.length) result.alt = alt;
  return result;
}

// A cleared alternative in the editor can be undefined, which has no JSON representation.
function formIngredient(line) {
  if (!Array.isArray(line?.alt)) return line;
  return { ...line, alt: Array.from(line.alt, choice => choice ?? null) };
}

export function dish(input) {
  const fields = Array.isArray(input?.ingredients)
    ? { ...input, ingredients: input.ingredients.map(formIngredient) } : input;
  const result = check(schema.dish, fields);

  if (!result.valid) return result;
  const { name, type = "", link = "", ingredients } = input;

  if (!isNoteLink(link)) return fail("link: Choose an existing Markdown note");
  return ok({
    name: name.trim(), type: type.trim(), link, ingredients: ingredients.map(ingredient),
  });
}
