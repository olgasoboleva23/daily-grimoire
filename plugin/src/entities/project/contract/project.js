// Check project window fields, changes from the page, stage names and web links.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";

const name = v.pipe(v.string(), v.trim(), v.nonEmpty("enter a name"));
const fields = {
  name, description: v.string(), status: v.string(), cover: v.nullable(v.string()),
  result: v.string(), notes: v.string(), showInCalendar: v.boolean(),
};
const patchSchema = v.partial(v.object(fields));
const projectSchema = v.object({
  name, description: v.optional(fields.description, ""),
  status: v.optional(fields.status, "active"),
  cover: v.optional(fields.cover, null),
});
const linkSchema = v.object({
  title: v.nullish(v.pipe(v.string(), v.trim()), ""),
  url: v.pipe(v.string(), v.trim(), v.regex(/^https?:\/\/\S+$/i, "a link must be a web address")),
});

export const project = input => check(projectSchema, input);

export const patch = input => check(patchSchema, input);

export const stageName = input => check(name, input);

export const link = input => check(linkSchema, input);
