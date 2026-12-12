import { RecordModel } from "#/shared/lib/recordModel.js";
import { cycle_boundaries } from "#/shared/db/tables.js";

export class CycleBoundary extends RecordModel {
  static scope = "cycle";
  static table = cycle_boundaries;
}
