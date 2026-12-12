import { RecordModel } from "#/shared/lib/recordModel.js";
import { journal_reasons } from "#/shared/db/index.js";

export class JournalReason extends RecordModel {
  static scope = "journals";
  static table = journal_reasons;
}
