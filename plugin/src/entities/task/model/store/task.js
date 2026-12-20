import { Store } from "#/shared/lib/store.js";
import { Task } from "../task.js";
import { TaskOccurrence } from "../taskOccurrence.js";
import { TaskOperations } from "../../operation/task.js";

export class TaskStore extends Store {
  constructor() {
    super({
      state: { ready: false, records: new Map(), rows: [], foodIds: new Set() },
      getters: {
        models: ({ records, rows }) => TaskStore.link(records, rows),
        occurrences: state => state.models.occurrences,
        catalog: state => state.models.tasks.filter(task => !task.isArchived),
        archived: state => state.models.tasks.filter(task => task.isArchived),
        pool: state => state.catalog.filter(task => task.isPool),
      },
    });
  }

  watch() {
    Task.watch(data => { Object.assign(this.state, data, { ready: true }); },
      () => { this.state.ready = false; }, TaskOperations.calendar);
  }

  static link(records, rows) {
    const tasks = new Map([...records].map(([id, record]) => [id, new Task(record, id)]));
    const occurrences = rows.map(row => new TaskOccurrence(row, tasks.get(row.task_id)))
      .filter(item => !(item.isOpen && item.task.isArchived));
    const planned = occurrences.filter(item => item.isOpen && item.date)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const offsets = new Map();

    for (const item of planned) {
      item.task.plan ??= item;
      if (!item.task.variants.length) continue;
      item.variantOffset = offsets.get(item.taskId) ?? 0;
      offsets.set(item.taskId, item.variantOffset + 1);
    }

    return { tasks: [...tasks.values()], occurrences };
  }
}

const store = new TaskStore();
store.watch();

export const useTaskStore = () => store.state;
