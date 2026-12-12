import { Store } from "#/shared/lib/store.js";
import { Task } from "../task.js";
import { TaskDefinition } from "../taskDefinition.js";
import { TaskOccurrence } from "../taskOccurrence.js";
import { TaskOperations } from "../../operation/task.js";
import { DATABASE, MASTER } from "#/shared/config/paths.js";
import { archive } from "../../contract/task.js";

export class TaskStore extends Store {
  constructor() {
    super({
      state: { ready: false, masterItems: [], records: new Map(), pool: [], archived: [] },
      getters: {
        tasks: ({ masterItems, records }) => Task.occurrences(masterItems, records),
      },
    });
  }

  watch() {
    TaskDefinition.watch(data => { Object.assign(this.state, data); },
      () => { this.state.ready = false; }, orm => ({
        ...TaskStore.fromRows(TaskOperations.readRecords(orm)),
        masterItems: TaskStore.occurrenceItems(TaskOccurrence.all(orm)), ready: true,
      }));
  }

  static occurrenceItems(rows) {
    return rows.map(row => ({
      id: row.task_id, path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: `occ:${row.id}`, raw: row.raw, status: row.status,
      text: row.raw.trimStart().replace(/^- \[.\] /, ""),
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

const store = new TaskStore();
store.watch();

export const useTaskStore = () => store.state;
