// Entries in the Projects page's journal, keyed by their IDs in notes.json.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { notes } from "../repository/notes.js";

class ProjectJournalStore extends Store {
  constructor({ repository }) {
    super({ state: { notes: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => { this.state.notes = repository.notesFrom(json); },
    });
  }
}

export const noteStore = new ProjectJournalStore({ repository: notes }).state;
