// The project journal records, keyed by ID in notes.json.
import { NOTES } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

class JournalRepository extends Collection {
  notesFrom(json) {
    const records = this.recordsFrom(json);

    return records === null ? null : new Map(Object.entries(records));
  }
}

export const notes = new JournalRepository(NOTES);
