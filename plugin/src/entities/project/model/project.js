// Rules for a project and reads of its own stored fields.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { projects } from "#/shared/db/tables.js";

export class Project extends RecordModel {
  static table = projects;
  static scope = "projects";

  static all() {
    return this.read(() => Project.select().from(projects)
      .orderBy(projects.position, projects.id).all());
  }

  get inCalendar() {
    const { showInCalendar, is_shown_in_calendar } = this.record;

    return (showInCalendar ?? is_shown_in_calendar) !== false;
  }

  get editableFields() {
    const { name, description, cover } = this.record;

    return [name, description ?? "", cover ?? null, this.inCalendar];
  }
}
