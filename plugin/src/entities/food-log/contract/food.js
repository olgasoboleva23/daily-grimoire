// Validate journal changes and the editable food settings.
import * as schema from "./food.yaml";
import { check, ok } from "#/shared/lib/check.js";

export function eaten(input) {
  const result = check(schema.eaten, input);

  return result.valid ? ok({ date: input.date, id: input.id }) : result;
}

export function removal(input) {
  const result = check(schema.removal, input);

  return result.valid ? ok({ date: input.date, index: input.index }) : result;
}

export function note(input) {
  const result = check(schema.note, input);

  return result.valid ? ok({ date: input.date, text: input.text.trim() }) : result;
}

export function marks(input) {
  const result = check(schema.marks, input);

  if (!result.valid) return result;
  return ok(input.map(mark => ({
    ...("tag" in mark && { tag: mark.tag }), icon: mark.icon.trim(), name: mark.name.trim(),
  })));
}

export const trainingTask = input => check(schema.id, input);
