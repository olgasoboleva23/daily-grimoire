// Apply journal changes to the current page-owned SQLite records.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/journal.js";
import { and, eq } from "drizzle-orm";
import { notes } from "#/shared/db/tables.js";
import { JournalEntry } from "../model/journalEntry.js";

const editorFields = record => [record.title ?? "", record.text ?? "", record.link ?? "",
  record.at ?? ""];

class JournalOperations extends RecordOperations {
  changedRecordMessage = "journal entry changed meanwhile: open its window again";

  addNote = async ({ owner = null, target, title = "", text = "", link = "",
    at = window.moment().format("YYYY-MM-DDTHH:mm") }) => {
    const result = contract.entry({ owner, target, title, text, link, at });

    return this.apply(result, ({ owner, target, ...fields }) =>
      JournalEntry.transaction(transaction => transaction.insert(notes).values({ ...fields,
        owner_kind: owner?.kind, owner_id: owner?.id,
        target_kind: target.kind, target_id: target.id,
      }).returning({ id: notes.id }).get().id), null);
  };

  editNote = (id, fields, before) => JournalEntry.transaction(transaction => {
    const current = JournalEntry.find(id, transaction);
    const check = this.checkRecord(current, () => contract.edit(fields), { before });

    if (!check.valid) return this.say(check.problem);
    transaction.update(notes).set(check.value).where(eq(notes.id, id)).run();
    return true;
  });

  removeNote = id => JournalEntry.transaction(transaction => !!transaction.delete(notes)
    .where(eq(notes.id, id))
    .returning({ id: notes.id }).get() || this.say(this.missingRecordMessage));

  removeOwned = (transaction, id) => transaction.delete(notes)
    .where(and(eq(notes.owner_kind, "project"), eq(notes.owner_id, id))).run();

  retarget = (transaction, stage, project) => transaction.update(notes)
    .set({ target_kind: "project", target_id: project })
    .where(and(eq(notes.target_kind, "stage"), eq(notes.target_id, stage))).run();
}

export const { addNote, editNote, removeNote, removeOwned, retarget } =
  new JournalOperations(JournalEntry, editorFields);
