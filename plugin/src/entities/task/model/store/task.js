import { Store } from "#/shared/lib/store.js";
import { Task } from "../task.js";
import { TaskDefinition } from "../taskDefinition.js";
import { TaskOccurrence } from "../taskOccurrence.js";
import { TaskOperations } from "../../operation/task.js";
import { DATABASE, MASTER } from "#/shared/config/paths.js";

export class TaskStore extends Store {
  constructor() {
    super({
      state: { ready: false, masterItems: [], records: new Map(), pool: [], archived: [] },
      getters: {
        tasks: ({ masterItems, records }) => Task.occurrences(masterItems, records),
        catalog: state => TaskStore.catalog(state.records, state.tasks),
      },
    });
  }

  watch() {
    TaskDefinition.watch(data => { Object.assign(this.state, data); },
      () => { this.state.ready = false; }, () => ({
        ...TaskStore.fromRows(TaskOperations.index()),
        masterItems: TaskStore.occurrenceItems(TaskOccurrence.all()), ready: true,
      }));
  }

  static occurrenceItems(rows) {
    return rows.map(row => ({
      id: row.task_id, path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: "occ:" + row.id, row,
    }));
  }

  // One card per active task. A card with no open plan can be scheduled or completed directly.
  static catalog(records, tasks) {
    const next = new Map();

    for (const task of tasks) {
      if (!task.isOpen) continue;
      const old = next.get(task.id);

      if (!old || task.date < old.date) next.set(task.id, task);
    }

    const cards = [];

    for (const [id, rec] of records) {
      if (rec.archived) continue;
      const plan = next.get(id);

      cards.push(plan && !rec.pool ? plan : Task.card(id, rec, MASTER, plan));
    }

    return cards;
  }

  static fromRows(rows) {
    const records = new Map(), pool = [], archived = [];

    for (const { id, ...rec } of rows) {
      records.set(id, rec);
      if (rec.archived) archived.push(Task.card(id, rec, DATABASE));
      else if (rec.pool) pool.push(Task.card(id, rec, MASTER));
    }

    return { records, pool, archived };
  }
}

const store = new TaskStore();
store.watch();

export const useTaskStore = () => store.state;
