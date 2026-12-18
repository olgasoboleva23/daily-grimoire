import { and, eq, isNull } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { notes } from "#/shared/db/index.js";

export class Note extends RecordModel {
  static table = notes;
  static scope = "notes";

  static memoFor(kind, id, date = null) {
    return and(isNull(notes.owner_id), eq(notes.target_kind, kind), eq(notes.target_id, id),
      date == null ? isNull(notes.date) : eq(notes.date, date));
  }
}
