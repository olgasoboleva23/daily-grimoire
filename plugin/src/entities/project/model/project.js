// The editable fields and calendar visibility of a stored project.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class Project extends RecordModel {
  get inCalendar() { return this.record.showInCalendar !== false; }

  get editableFields() {
    const { name, description, cover } = this.record;

    return [name, description ?? "", cover ?? null, this.inCalendar];
  }
}
