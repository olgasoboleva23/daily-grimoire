import { and, eq } from "drizzle-orm";
import { notes } from "#/shared/db/index.js";
import { Note } from "../model/note.js";

export class NoteOperations {
  // Runs inside the target's transaction. An explicit null means the editor saw an empty field.
  static saveMemo({ target, date = null, text, noteId }) {
    const where = Note.memoFor(target.kind, target.id, date);
    const columns = { id: notes.id, note: notes.text };

    if (noteId === undefined) noteId = Note.select({ id: notes.id }).where(where).get()?.id;
    if (noteId == null) {
      if (!text) return true;
      return Note.insert().values({ target_kind: target.kind, target_id: target.id, date, text })
        .onConflictDoNothing().returning(columns).get();
    }

    const query = text ? Note.updateTable().set({ text }) : Note.delete();

    return query.where(and(eq(notes.id, noteId), where)).returning(columns).get();
  }
}
