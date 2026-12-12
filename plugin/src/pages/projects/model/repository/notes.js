import { and, eq } from "drizzle-orm";
import { Records } from "#/shared/db/records.js";
import { notes as entries } from "#/shared/db/tables.js";
import { noteFields, noteColumns } from "./noteRows.js";

class JournalRepository extends Records {
  decode = noteFields;
  encode = noteColumns;

  removeOwned(orm, key) {
    orm.delete(entries).where(and(
      eq(entries.owner_kind, "project"), eq(entries.owner_id, key),
    )).run();
  }

  retarget(orm, stageId, projectId) {
    orm.update(entries).set({ target_kind: "project", target_id: projectId })
      .where(and(eq(entries.target_kind, "stage"), eq(entries.target_id, stageId))).run();
  }
}

export const notes = new JournalRepository(entries, "projectNotes");
