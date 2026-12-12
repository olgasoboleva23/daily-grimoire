import { RecordModel } from "#/shared/lib/recordModel.js";
import { rewards } from "#/shared/db/tables.js";

export class Reward extends RecordModel {
  static scope = "rewards";
  static table = rewards;
}
