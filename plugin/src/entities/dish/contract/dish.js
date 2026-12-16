// Check editable dish fields and shape ingredients for storage.
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./dish.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

export class DishContract {
  static UNITS = schema.unit.enum;

  static create(input) {
    // A cleared alternative can still be an empty slot in an editor's draft.
    const fields = Array.isArray(input?.ingredients) ? {
      ...input, ingredients: input.ingredients.map(line => Array.isArray(line?.alt)
        ? { ...line, alt: Array.from(line.alt, choice => choice ?? null) } : line),
    } : input;
    const result = check(schema.dish, fields);

    if (!result.valid) return result;
    const { link, ingredients } = result.value;

    if (!isNoteLink(link)) return fail(tr("planning.recipes.recipeNoteMissing"));
    for (const line of ingredients) {
      const choices = line.alt?.filter(choice => choice?.item);

      if (choices?.length) line.alt = choices;
      else delete line.alt;
    }

    return result;
  }

  static update(formValues, originalDish, offeredTypes) {
    const { type } = originalDish;
    const keepType = !formValues.type && type && offeredTypes && !offeredTypes.includes(type);
    const result = this.create(keepType ? { ...formValues, type } : formValues);

    return result.valid ? ok({ ...originalDish, ...result.value }) : result;
  }
}
