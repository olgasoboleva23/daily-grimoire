// Required fields for creating a Markdown note from a supported template.
import * as schema from "./doc.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { daily, KINDS } from "./kind.js";

const templates = [daily, ...Object.values(KINDS)];

export function doc(kind, values, folder) {
  if (!templates.includes(kind)) return fail("choose a note template");
  const fields = kind === daily ? schema.daily
    : kind === KINDS.journal ? schema.journal : schema.doc;
  const result = check(fields, { kind, folder, values });

  if (!result.valid) return result;
  if (kind.statuses && !kind.statuses.some(option => option.value === values.status))
    return fail("values.status: choose a status");
  if (kind.types && !kind.types.some(option => option.value === values.media_type))
    return fail("values.media_type: choose a media type");
  const copy = { ...values };

  delete copy.__proto__;
  delete copy.prototype;
  delete copy.constructor;
  if (kind === KINDS.journal && Array.isArray(values.reasons)) copy.reasons = [...values.reasons];
  return ok({ kind, values: copy, folder });
}
