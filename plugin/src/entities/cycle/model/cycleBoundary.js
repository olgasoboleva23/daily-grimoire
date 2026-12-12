import { DbModel } from "#/shared/db/dbModel.js";
import { cycle_boundaries } from "#/shared/db/tables.js";

export class CycleBoundary extends DbModel {
  static scope = "cycle";
  static table = cycle_boundaries;
}
