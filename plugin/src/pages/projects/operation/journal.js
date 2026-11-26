// Apply journal changes to the current page-owned records in notes.json.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/journal.js";
import { JournalEntry } from "../model/journalEntry.js";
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

  removeOwned = key => this.repository.edit(all => {
    const owned = Object.entries(all).filter(([, n]) => new JournalEntry(n).belongsTo(key));

    if (!owned.length) return null;
    for (const [id] of owned) delete all[id];
    return all;
  });

  retarget = (stage, key) => this.repository.edit(all => {
    const related = Object.values(all).filter(n => new JournalEntry(n).targetsStage(stage));

    if (!related.length) return null;
    for (const n of related) n.target = { kind: "project", id: key };
    return all;
  });
}

export const { addNote, editNote, removeNote, removeOwned, retarget } =
  new JournalOperations(notes, editorFields);
