import { Store } from "#/shared/lib/store.js";
import { JournalEntry } from "../journalEntry.js";
import { JournalOperations } from "../../operation/journal.js";

class ProjectJournalStore extends Store {
  constructor() {
    super({ state: { notes: null } });
  }

  watch() {
    JournalEntry.watch(rows => {
      this.state.notes = rows && new Map(rows.map(row => [row.id, row]));
    }, undefined, JournalOperations.index);
  }
}

const store = new ProjectJournalStore();
store.watch();

export const useNoteStore = () => store.state;
