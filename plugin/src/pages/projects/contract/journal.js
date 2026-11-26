// Validate editable journal fields and the reference chosen when creating an entry.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

const fields = { title: v.string(), text: v.string(), link: v.string(), at: v.string() };
const reference = v.object({ kind: v.string(), id: v.string() });
const link = v.check(note => isNoteLink(note.link), "Choose an existing Markdown note");

export const hasContent = ({ title, text, link }) => !!(title.trim() || text.trim() || link);

export const emptyEntryMessage = "write a title, a text or a note";

const content = v.check(hasContent, emptyEntryMessage);
const entrySchema = v.pipe(v.object({ ...fields, owner: v.nullable(reference), target: reference }),
  link, content);
const editSchema = v.pipe(v.object(fields), link, content);

export const entry = input => check(entrySchema, input);

export const edit = input => check(editSchema, input);
