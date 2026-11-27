// The records in tasks.json and their stale-checked, merged writes.
import { say } from "#/shared/ui/notice.js";
import { TASK_RECORDS } from "#/shared/config/index.js";
import { app } from "#/shared/host/index.js";
import { Collection } from "#/shared/vault/index.js";
import { Task } from "../task.js";

class TaskRepository extends Collection {
  tasksFrom(json) {
    const records = new Map(Object.entries(this.recordsFrom(json) ?? {}));
    const pool = [...records].filter(([, rec]) => rec.pool)
      .map(([id, rec]) => Task.of({ id, pool: true, rec, path: this.path }));

    return { records, pool };
  }

  // tasks.json parsed ({} when missing); null and a notice when it isn't valid JSON
  recordsFromDisk = async () => {
    try {
      const file = app.vault.getFileByPath(this.path);
      const text = file && await app.vault.read(file);

      return JSON.parse(text || "{}");
    } catch {
      say("tasks.json isn't valid JSON — task not saved");
      return null;
    }
  };
}

export const records = new TaskRepository(TASK_RECORDS);

export const { recordsFromDisk } = records;
