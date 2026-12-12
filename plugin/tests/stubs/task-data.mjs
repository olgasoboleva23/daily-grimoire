// Seed the same task store used by mounted views and operations.
import { MASTER } from "#/shared/config/index.js";
import { taskDatabase } from "#/entities/task/model/repository/taskDatabase.js";
import { Task } from "#/entities/task/model/task.js";
import { records } from "#/entities/task/model/repository/tasks.js";
import { taskStore } from "#/entities/task/model/store/task.js";

export const setMaster = text => { taskStore.masterItems = Task.itemsFrom(MASTER, text); };
export const setTaskRecords = json => Object.assign(taskStore, records.tasksFrom(json));

// Seed definitions and active/archived occurrence trees in one saved snapshot.
export function seedTasks(records = {}, text = "") {
  return taskDatabase.write(tables => {
    for (const [id, record] of Object.entries(records)) tables.setRecord(id, record);
    let position = tables.rows().length;
    const insert = (block, archived) => {
      const ids = new Map();

      for (const item of Task.itemsFrom(MASTER, block)) {
        const id = Task.idOf(item.raw);
        if (id && !tables.record(id)) tables.setRecord(id, {});
        const parent = ids.get(item.parent) ?? null;
        const key = tables.insert(item.raw, parent, position++);
        ids.set(item.line, key);
        if (archived) tables.updateOccurrence(tables.row(key), { raw: item.raw, parent, archived });
      }
    };

    insert(text, false);
    for (const record of Object.values(records))
      for (const block of record.archived ?? []) insert(block, true);
    return true;
  });
}
