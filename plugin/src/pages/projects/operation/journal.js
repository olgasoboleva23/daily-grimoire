// Apply journal changes to the current page-owned SQLite records.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/journal.js";
import { notes } from "../model/repository/notes.js";

const editorFields = record => [record.title ?? "", record.text ?? "", record.link ?? "",
  record.at ?? ""];

class JournalOperations extends RecordOperations {
  changedRecordMessage = "journal entry changed meanwhile: open its window again";

  addNote = async ({ owner = null, target, title = "", text = "", link = "",
    at = window.moment().format("YYYY-MM-DDTHH:mm") }) => {
    const result = contract.entry({ owner, target, title, text, link, at });

    return this.add(result, "n", null);
  };

  editNote = (id, fields, before) => this.change(id, () => contract.edit(fields),
    (current, value) => ({ ...current, ...value }), { before });

  removeNote = id => this.remove(id);

  removeOwned = (orm, key) => this.repository.removeOwned(orm, key);

  retarget = (orm, stage, key) => this.repository.retarget(orm, stage, key);
}

export const { addNote, editNote, removeNote, removeOwned, retarget } =
  new JournalOperations(notes, editorFields);
