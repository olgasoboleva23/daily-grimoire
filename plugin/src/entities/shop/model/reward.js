import { DbModel } from "#/shared/db/dbModel.js";
import { rewards } from "#/shared/db/tables.js";

export class Reward extends DbModel {
  static scope = "rewards";
  static table = rewards;
}
