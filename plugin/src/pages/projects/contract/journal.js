// Validate editable journal fields and the reference chosen when creating an entry.
import * as schema from "./journal.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

export const hasContent = schema.content;

export const emptyEntryMessage = "write a title, a text or a note";

const reference = ({ kind, id }) => ({ kind, id });

function journal(validator, input) {
  const result = check(validator, input);

  if (!result.valid) return result;
  if (!isNoteLink(input.link)) return fail("Choose an existing Markdown note");
  if (!hasContent(input)) return fail(emptyEntryMessage);
  const { title, text, link, at } = input;
  const fields = { title, text, link, at };

  if (validator === schema.edit) return ok(fields);
  return ok({ ...fields, owner: input.owner && reference(input.owner),
    target: reference(input.target) });
}

export const entry = input => journal(schema.entry, input);

export const edit = input => journal(schema.edit, input);
