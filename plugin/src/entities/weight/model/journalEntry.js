import { RecordModel } from "#/shared/lib/recordModel.js";
import { journal_entries } from "#/shared/db/index.js";

export class JournalEntry extends RecordModel {
  static scope = "journals";
  static table = journal_entries;
}
