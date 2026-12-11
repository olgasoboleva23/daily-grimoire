// Publish definitions and occurrences from the same saved database version.
import { taskDatabase } from "../repository/taskDatabase.js";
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
  }

  async start(plugin) {
    await taskDatabase.start(plugin, (records, items) => {
      Object.assign(this.state, this.repository.tasksFrom(records), { masterItems: items, ready: true });
    });
    plugin.register(() => { this.state.ready = false; });
  }
}

const store = new TaskStore({ repository: records });
export const taskStore = store.state;
export const startTasks = plugin => store.start(plugin);
