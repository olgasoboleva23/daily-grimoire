// Master.md supplies task occurrences, tasks.json supplies their records and the pool.
import { MASTER } from "#/shared/config/index.js";
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { Task } from "../task.js";
import { records } from "../repository/tasks.js";

class TaskStore extends Store {
  constructor({ repository }) {
    super({
      state: { masterItems: [], records: new Map(), pool: [], archived: [] },
      getters: {
        tasks: ({ masterItems, records }) => Task.occurrences(masterItems, records),
        ready: () => vaultSync.ready.value,
      },
    });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => Object.assign(this.state, repository.tasksFrom(json)),
    });
    vaultSync.watchFile({
      path: MASTER,
      onChange: text => { this.state.masterItems = Task.itemsFrom(MASTER, text); },
    });
  }
}

export const taskStore = new TaskStore({ repository: records }).state;
