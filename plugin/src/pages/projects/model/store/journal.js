import { Store } from "#/shared/lib/store.js";
import { notes } from "../repository/notes.js";

class ProjectJournalStore extends Store {
  constructor(repository) {
    super({ state: { notes: null } });
    repository.watchRows(rows => {
      this.state.notes = rows && new Map(rows.map(({ id, ...fields }) =>
        [id, repository.decode(fields)]));
    });
  }
}

export const noteStore = new ProjectJournalStore(notes).state;
