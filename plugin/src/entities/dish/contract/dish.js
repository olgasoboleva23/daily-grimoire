// Check editable dish fields and shape ingredients for storage.
import * as schema from "./dish.yaml";
import { check, fail } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

// The editor also uses null for an unset amount and undefined for a cleared alternative.
function formPortion(line) {
  return line?.amount === null ? { ...line, amount: undefined } : line;
}

function formIngredient(line) {
  if (!Array.isArray(line?.alt)) return formPortion(line);
  return { ...formPortion(line), alt: Array.from(line.alt, choice => formPortion(choice) ?? null) };
}

export function dish(input) {
  const fields = Array.isArray(input?.ingredients)
    ? { ...input, ingredients: input.ingredients.map(formIngredient) } : input;
  const result = check(schema.dish, fields);

  if (!result.valid) return result;
  const { link, ingredients } = result.value;

  if (!isNoteLink(link)) return fail("link: Choose an existing Markdown note");
  for (const line of ingredients) {
    const choices = line.alt?.filter(choice => choice?.item);

    if (choices?.length) line.alt = choices;
    else delete line.alt;
  }

  return result;
}
