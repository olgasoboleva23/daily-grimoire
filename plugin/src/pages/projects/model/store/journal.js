import { Store } from "#/shared/lib/store.js";
import { JournalEntry } from "../journalEntry.js";

class ProjectJournalStore extends Store {
  constructor() {
    super({ state: { notes: null } });
    JournalEntry.watch(rows => {
      this.state.notes = rows && new Map(rows.map(row => [row.id, row]));
    });
  }
}

export const noteStore = new ProjectJournalStore().state;
