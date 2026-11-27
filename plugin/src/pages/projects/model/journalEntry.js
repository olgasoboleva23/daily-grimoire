// The content, owner and target of one stored project journal entry.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class JournalEntry extends RecordModel {
  belongsTo(project) {
    return this.record.owner?.kind === "project" && this.record.owner.id === project;
  }

  targetsStage(stage) {
    return this.record.target.kind === "stage" && this.record.target.id === stage;
  }
}
