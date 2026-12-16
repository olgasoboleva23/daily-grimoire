import { RecordModel } from "#/shared/lib/recordModel.js";
import { notes } from "#/shared/db/index.js";

export class Note extends RecordModel {
  static table = notes;
  static scope = "notes";
}
