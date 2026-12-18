// Check project window fields, changes from the page, stage names and web links.
import * as schema from "./project.yaml";
import { check, ok } from "#/shared/lib/check.js";

export class ProjectContract {
  static create = input => check(schema.project, input);

  static editFields({ name, description, showInCalendar }) {
    const result = check(schema.editor, { name, description });

    if (result.valid) result.value.showInCalendar = showInCalendar !== false;
    return result;
  }

  static update(input) {
    const result = check(schema.patch, input);

    if (!result.valid) return result;
    const { showInCalendar, ...fields } = result.value;

    if (fields.notes !== undefined && !fields.notes.trim()) fields.notes = "";
    if (showInCalendar !== undefined) fields.is_shown_in_calendar = showInCalendar;
    return ok(fields);
  }

  static stageName = input => check(schema.name, input);

  static link(input) {
    const result = check(schema.link, input);

    if (result.valid && result.value.title === null) result.value.title = "";
    return result;
  }
}
