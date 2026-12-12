import { Store } from "#/shared/lib/store.js";
import { Task } from "../task.js";
import { TaskDefinition } from "../taskDefinition.js";
import { TaskOccurrence } from "../taskOccurrence.js";
import { DATABASE } from "#/shared/config/paths.js";
import { archive } from "../../contract/task.js";

export class TaskStore extends Store {
  constructor() {
    super({
      state: { ready: false, masterItems: [], records: new Map(), pool: [], archived: [] },
      getters: {
        tasks: ({ masterItems, records }) => Task.occurrences(masterItems, records),
      },
    });
    TaskDefinition.watch(data => { Object.assign(this.state, data); },
      () => { this.state.ready = false; }, orm => ({
        ...TaskStore.fromRows(TaskDefinition.readAll(orm)),
        masterItems: TaskOccurrence.items(TaskOccurrence.readAll(orm)), ready: true,
      }));
  }

  static fromRows(rows) {
    const records = new Map(), pool = [], archived = [];

    for (const { id, ...rec } of rows) {
      records.set(id, rec);
      if ("archived" in rec) {
        if (!archive(rec.archived).valid) throw new TypeError(`Invalid archived copies for ${id}`);
        archived.push(Task.fromArchive(id, rec, DATABASE));
      } else if (rec.pool) pool.push(Task.of({ id, pool: true, rec, path: DATABASE }));
    }

    return { records, pool, archived };
  }
}

export const taskStore = new TaskStore().state;
