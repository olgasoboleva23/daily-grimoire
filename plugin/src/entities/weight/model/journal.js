import { RecordModel } from "#/shared/lib/recordModel.js";
import { journals } from "#/shared/db/tables.js";

export class Journal extends RecordModel {
  static scope = "journals";
  static table = journals;
}
