// The content, owner and target of one stored project journal entry.
import { Record } from "#/shared/lib/record.js";

export class JournalEntry extends Record {
  belongsTo(project) {
    return this.record.owner?.kind === "project" && this.record.owner.id === project;
  }

  targetsStage(stage) {
    return this.record.target.kind === "stage" && this.record.target.id === stage;
  }
}
