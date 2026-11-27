// Check project window fields, changes from the page, stage names and web links.
import * as schema from "./project.yaml";
import { check } from "#/shared/lib/check.js";

export const project = input => check(schema.project, input);

export const patch = input => check(schema.patch, input);

export const stageName = input => check(schema.name, input);

export function link(input) {
  const result = check(schema.link, input);

  if (result.valid && result.value.title === null) result.value.title = "";
  return result;
}
