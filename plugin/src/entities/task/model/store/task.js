// Publish definitions and occurrences from the same saved database version.
import { TaskTables } from "../repository/taskTables.js";
import { Collection } from "#/shared/db/collection.js";
import { Store } from "#/shared/lib/store.js";
import { Task } from "../task.js";
import { records } from "../repository/tasks.js";

class TaskStore extends Store {
  constructor({ repository }) {
    super({
      state: { ready: false, masterItems: [], records: new Map(), pool: [], archived: [] },
      getters: {
        tasks: ({ masterItems, records }) => Task.occurrences(masterItems, records),
      },
    });
    this.repository = repository;
    Collection.watch({
      scope: "tasks",
      onChange: rows => this.#publish(rows),
      onClose: () => { this.state.ready = false; },
    });
  }

  #publish(rows) {
    const tables = new TaskTables(rows);
    Object.assign(this.state, this.repository.tasksFrom(tables.allRecords()),
      { masterItems: tables.items(), ready: true });
  }
}

const store = new TaskStore({ repository: records });

export const taskStore = store.state;
