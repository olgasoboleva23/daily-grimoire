// Task definitions, pool membership and archived copies from the SQLite tasks table.
import { taskDatabase, DATABASE } from "./taskDatabase.js";
import { Collection } from "#/shared/vault/index.js";
import { Task } from "../task.js";
import { archive } from "../../contract/task.js";

class TaskRepository extends Collection {
  tasksFrom(json) {
    const records = new Map(Object.entries(this.recordsFrom(json) ?? {}));
    const pool = [], archived = [];

    for (const [id, rec] of records) {
      if ("archived" in rec) {
        if (!archive(rec.archived).valid || rec.archived.some(line => Task.idOf(line) !== id))
          throw new TypeError(`Invalid archived copies for ${id}`);
        archived.push(Task.fromArchive(id, rec, this.path));
      } else if (rec.pool) pool.push(Task.of({ id, pool: true, rec, path: this.path }));
    }

    return { records, pool, archived };
  }

  all = () => taskDatabase.read(tables => tables.allRecords());
  edit = change => taskDatabase.write(tables => tables.editRecords(change));
}

export const records = new TaskRepository(DATABASE);
