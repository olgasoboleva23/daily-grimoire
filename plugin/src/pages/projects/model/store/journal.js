import { Store } from "#/shared/lib/store.js";
import { notes } from "../repository/notes.js";

class ProjectJournalStore extends Store {
  constructor(repository) {
    super({ state: { notes: null } });
    repository.watch(records => {
      this.state.notes = records && new Map(Object.entries(records));
    });
  }
}

export const noteStore = new ProjectJournalStore(notes).state;
