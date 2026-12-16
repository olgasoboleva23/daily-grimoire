// Apply journal changes to the current page-owned SQLite records.
import { t as tr } from "#/shared/i18n/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ProjectJournalContract } from "../contract/journal.js";
import { and, eq, ne } from "drizzle-orm";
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
      owner: owner_id === null ? null : { kind: owner_kind, id: owner_id },
      target: { kind: target_kind, id: target_id } };
  }

  static index() {
    return Note.read(() => Note.select()
      .where(ne(notes.target_kind, "course")).orderBy(notes.id).all()
      .map(JournalOperations.#noteFields));
  }

  addNote = async ({ owner = null, target, title = "", text = "", link = "",
    at = window.moment().format("YYYY-MM-DDTHH:mm") }) => {
    const result = ProjectJournalContract.create({ owner, target, title, text, link, at });

    return this.apply(result, ({ owner, target, ...fields }) =>
      Note.transaction(() => Note.insert().values({ ...fields,
        owner_kind: owner?.kind, owner_id: owner?.id,
        target_kind: target.kind, target_id: target.id,
      }).returning({ id: notes.id }).get().id), null);
  };

  editNote = (id, fields, before) => Note.transaction(() => {
    const current = Note.select().where(and(eq(notes.id, id), ne(notes.target_kind, "course")))
      .get();
    const check = this.checkRecord(current,
      () => ProjectJournalContract.update(fields), { before });

    if (!check.valid) return this.say(check.problem);
    return Note.updateChanged(id, check.value, current);
  });

  removeNote = id => Note.transaction(() => !!Note.delete()
    .where(and(eq(notes.id, id), ne(notes.target_kind, "course")))
    .returning({ id: notes.id }).get() || this.say(this.missingRecordMessage));

  removeOwned = (id) => Note.delete()
    .where(and(eq(notes.owner_kind, "project"), eq(notes.owner_id, id))).run();

  retarget = (stage, project) => Note.updateTable()
    .set({ target_kind: "project", target_id: project })
    .where(and(eq(notes.target_kind, "stage"), eq(notes.target_id, stage))).run();
}

export const { addNote, editNote, removeNote, removeOwned, retarget } =
  new JournalOperations();
