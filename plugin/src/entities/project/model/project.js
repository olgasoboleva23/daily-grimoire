// The editable fields and calendar visibility of a stored project.
import { Record } from "#/shared/lib/record.js";

export class Project extends Record {
  get inCalendar() { return this.record.showInCalendar !== false; }

  get editableFields() {
    const { name, description, cover } = this.record;

    return [name, description ?? "", cover ?? null, this.inCalendar];
  }
}
