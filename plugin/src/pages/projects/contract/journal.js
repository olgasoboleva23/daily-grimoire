// Validate editable journal fields and the reference chosen when creating an entry.
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./journal.yaml";
import { check, fail } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

export const hasContent = schema.content;

export const emptyEntryMessage = tr("planning.projects.entryRequired");

function journal(validator, input) {
  const result = check(validator, input);

  if (!result.valid) return result;
  if (!isNoteLink(result.value.link)) return fail(tr("planning.projects.existingNote"));
  if (!hasContent(result.value)) return fail(emptyEntryMessage);
  return result;
}

export const entry = input => journal(schema.entry, input);

export const edit = input => journal(schema.edit, input);
