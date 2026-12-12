import { RecordModel } from "#/shared/lib/recordModel.js";
import { journal_entry_reasons } from "#/shared/db/index.js";

export class JournalEntryReason extends RecordModel {
  static scope = "journals";
  static table = journal_entry_reasons;
}
