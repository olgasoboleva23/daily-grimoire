// Apply journal changes to the current page-owned SQLite records.
import { t as tr } from "#/shared/i18n/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ProjectJournalContract } from "../contract/journal.js";
import { and, eq } from "drizzle-orm";
import { notes } from "#/shared/db/tables.js";
import { JournalEntry } from "../model/journalEntry.js";

export class JournalOperations extends RecordOperations {
  constructor() {
    super(JournalEntry, ({ title, text, link, at }) =>
      [title ?? "", text ?? "", link ?? "", at ?? ""]);
  }

  changedRecordMessage = tr("planning.projects.entryChanged");

  static #noteFields({ owner_kind, owner_id, target_kind, target_id, ...fields }) {
    return { ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)),
      owner: owner_id === null ? null : { kind: owner_kind, id: owner_id },
      target: { kind: target_kind, id: target_id } };
  }

  static index() {
    return JournalEntry.read(() => JournalEntry.all().map(JournalOperations.#noteFields));
  }

  addNote = async ({ owner = null, target, title = "", text = "", link = "",
    at = window.moment().format("YYYY-MM-DDTHH:mm") }) => {
    const result = ProjectJournalContract.create({ owner, target, title, text, link, at });

    return this.apply(result, ({ owner, target, ...fields }) =>
      JournalEntry.transaction(() => JournalEntry.insert().values({ ...fields,
        owner_kind: owner?.kind, owner_id: owner?.id,
        target_kind: target.kind, target_id: target.id,
      }).returning({ id: notes.id }).get().id), null);
  };

  editNote = (id, fields, before) => JournalEntry.transaction(() => {
    const current = JournalEntry.find(id);
    const check = this.checkRecord(current,
      () => ProjectJournalContract.update(fields), { before });

    if (!check.valid) return this.say(check.problem);
    JournalEntry.updateTable().set(check.value).where(eq(notes.id, id)).run();
    return true;
  });

  removeNote = id => JournalEntry.transaction(() => !!JournalEntry.delete()
    .where(eq(notes.id, id))
    .returning({ id: notes.id }).get() || this.say(this.missingRecordMessage));

  removeOwned = (id) => JournalEntry.delete()
    .where(and(eq(notes.owner_kind, "project"), eq(notes.owner_id, id))).run();

  retarget = (stage, project) => JournalEntry.updateTable()
    .set({ target_kind: "project", target_id: project })
    .where(and(eq(notes.target_kind, "stage"), eq(notes.target_id, stage))).run();
}

export const { addNote, editNote, removeNote, removeOwned, retarget } =
  new JournalOperations();
