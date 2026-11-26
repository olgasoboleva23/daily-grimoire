// Required fields for creating a Markdown note from a supported template.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { isDate } from "#/shared/lib/dates.js";
import { daily, KINDS } from "./kind.js";

const templates = [daily, ...Object.values(KINDS)];
const templateSchema = v.custom(kind => templates.includes(kind), "choose a note template");
const title = v.pipe(v.string(), v.check(text => !!text.trim(), "enter a note title"));
const choice = (options, message) =>
  v.pipe(v.string(), v.picklist(options.map(option => option.value), message));

export function doc(kind, values, folder) {
  const template = check(templateSchema, kind);

  if (!template.valid) return template;
  const fields = {
    title,
    ...(kind === daily && { date: v.pipe(v.string(), v.check(isDate, "choose a note date")) }),
    ...(kind.statuses && { status: choice(kind.statuses, "choose a status") }),
    ...(kind.types && { media_type: choice(kind.types, "choose a media type") }),
    ...(kind === KINDS.journal && { reasons: v.nullish(v.array(v.string())) }),
  };

  return check(v.object({ kind: v.unknown(), folder: v.string(), values: v.looseObject(fields) }),
    { kind, values, folder });
}
