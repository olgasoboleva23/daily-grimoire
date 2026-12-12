// The owner and target remain separate even when a task or stage is removed.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { notes } from "#/shared/db/tables.js";

export class JournalEntry extends RecordModel {
  static table = notes;
  static scope = "projectNotes";

  belongsTo(project) {
    const { owner, owner_kind, owner_id } = this.record;

    return (owner?.kind ?? owner_kind) === "project" && (owner?.id ?? owner_id) === project;
  }
}
