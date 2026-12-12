import { RecordModel } from "#/shared/lib/recordModel.js";
import { journal_reason_options } from "#/shared/db/index.js";

export class JournalReasonOption extends RecordModel {
  static scope = "journals";
  static table = journal_reason_options;
}
