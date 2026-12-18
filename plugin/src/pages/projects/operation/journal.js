// Apply journal changes to the current page-owned SQLite records.
import { t as tr } from "#/shared/i18n/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ProjectJournalContract } from "../contract/journal.js";
import { and, eq } from "drizzle-orm";
import { notes } from "#/shared/db/tables.js";
import { Note } from "#/entities/note/index.js";

export class JournalOperations extends RecordOperations {
  constructor() {
    super(Note, ({ title, text, link, at }) =>
      [title ?? "", text ?? "", link ?? "", at ?? ""]);
  }

  changedRecordMessage = tr("planning.projects.entryChanged");

  static #noteFields({ owner_kind, owner_id, target_kind, target_id, ...fields }) {
    return { ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)),
      owner: { kind: owner_kind, id: owner_id },
      target: { kind: target_kind, id: target_id } };
  }

  static index() {
    return Note.read(() => Note.select()
      .where(eq(notes.owner_kind, "project")).orderBy(notes.id).all()
      .map(JournalOperations.#noteFields));
  }

  addNote = async ({ owner, target, title = "", text = "", link = "",
    at = window.moment().format("YYYY-MM-DDTHH:mm") }) => {
    const result = ProjectJournalContract.create({ owner, target, title, text, link, at });

    return this.apply(result, ({ owner, target, ...fields }) =>
      Note.transaction(() => Note.insert().values({ ...fields,
        owner_kind: owner.kind, owner_id: owner.id,
        target_kind: target.kind, target_id: target.id,
      }).returning({ id: notes.id }).get().id).catch(error => {
        if ((error.cause ?? error).message !== "invalid project note") throw error;
        this.say(this.changedRecordMessage);
        return null;
      }), null);
  };

  editNote = (id, fields, before) => Note.transaction(() => {
    const current = Note.select().where(and(eq(notes.id, id), eq(notes.owner_kind, "project")))
      .get();
    const check = this.checkRecord(current,
      () => ProjectJournalContract.update(fields), { before });

    if (!check.valid) return this.say(check.problem);
    return Note.updateChanged(id, check.value, current);
  });

  removeNote = id => Note.transaction(() => !!Note.delete()
    .where(and(eq(notes.id, id), eq(notes.owner_kind, "project")))
    .returning({ id: notes.id }).get() || this.say(this.missingRecordMessage));
}

export const { addNote, editNote, removeNote } = new JournalOperations();
