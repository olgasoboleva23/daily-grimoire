// Seed the same task store used by mounted views and operations.
import { MASTER } from "#/shared/config/index.js";
import { TaskEdit } from "#/entities/task/operation/taskEdit.js";
import { Task } from "#/entities/task/model/task.js";
import { TaskStore } from "#/entities/task/model/store/task.js";
import { useTaskStore } from "#/entities/task/model/store/task.js";

const taskStore = useTaskStore();

// Fixture shorthand: the leading decimal description names the seeded definition.
export const fixtureTaskId = raw => {
  const match = /^\s*- \[.\] (\d+)(?=\s|$)/.exec(raw);
  return match ? Number(match[1]) : null;
};
export const fixtureTaskRows = lines => lines.map(raw => ({ raw, task_id: fixtureTaskId(raw) }));
export const fixtureTaskItems = (path, text, ids) => Task.itemsFrom(path, text).map((item, index) =>
  ({ ...item, id: ids ? ids[index] : fixtureTaskId(item.raw) }));
export const setMaster = (text, ids) => { taskStore.masterItems = fixtureTaskItems(MASTER, text, ids); };
export const setTaskRecords = json => Object.assign(taskStore, TaskStore.fromRows(Object.entries(json).map(([id, record]) => ({ id: Number(id), ...record }))));

// Seed definitions and active/archived occurrence trees in one saved snapshot.
export function seedTasks(records = {}, text = "", rowIds) {
  return TaskEdit.transaction(tables => {
    for (const [id, record] of Object.entries(records)) tables.setRecord(Number(id), record);
    let position = tables.rows().length;
    const insert = (block, archived, taskIds) => {
      const ids = new Map();

      for (const [index, item] of Task.itemsFrom(MASTER, block).entries()) {
        const id = taskIds ? taskIds[index] : fixtureTaskId(item.raw);
        if (id && !tables.record(id)) tables.setRecord(id, {});
        const parent = ids.get(item.parent) ?? null;
        const key = tables.insert({ raw: item.raw, task_id: id }, parent, position++);
        ids.set(item.line, key);
        if (archived) tables.updateOccurrence(tables.row(key), { raw: item.raw, parent, archived });
      }
    };

    insert(text, false, rowIds);
    for (const record of Object.values(records))
      for (const block of record.archived ?? []) insert(block, true);
    return true;
  });
}
