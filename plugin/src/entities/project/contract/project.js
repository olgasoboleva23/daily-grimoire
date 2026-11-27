// Check project window fields, changes from the page, stage names and web links.
import * as schema from "./project.yaml";
import { check, ok } from "#/shared/lib/check.js";

export function project(input) {
  const result = check(schema.project, input);

  if (!result.valid) return result;
  const { name, description = "", status = "active", cover = null } = input;

  return ok({ name: name.trim(), description, status, cover });
}

export function patch(input) {
  const result = check(schema.patch, input);

  if (!result.valid) return result;
  const fields = ["name", "description", "status", "cover", "result", "notes", "showInCalendar"];
  const present = fields.filter(key => key in input);
  const value = Object.fromEntries(present.map(key => [key, input[key]]));

  if (value.name !== undefined) value.name = value.name.trim();
  return ok(value);
}

export function stageName(input) {
  const result = check(schema.name, input);

  return result.valid ? ok(input.trim()) : result;
}

export function link(input) {
  const result = check(schema.link, input);

  return result.valid ? ok({ title: (input.title ?? "").trim(), url: input.url.trim() }) : result;
}
