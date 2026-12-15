import { TaskOccurrence } from "#/entities/task/model/taskOccurrence.js";
// Seed the same task store used by mounted views and operations.
import { Goal } from "#/entities/goal/model/goal.js";
import { goals } from "#/shared/db/tables.js";
import { MASTER } from "#/shared/config/index.js";
import { TaskOperations } from "#/entities/task/operation/task.js";
import { TasksPluginLine } from "#/entities/task/model/tasksPluginLine.js";
import { TaskGroup } from "#/entities/task/model/taskGroup.js";
import { Task } from "#/entities/task/model/task.js";
import { TaskStore } from "#/entities/task/model/store/task.js";
import { useTaskStore } from "#/entities/task/model/store/task.js";

const taskStore = useTaskStore();

// Fixture shorthand: the leading decimal description names the seeded definition.
export const fixtureTaskId = raw => {
  const match = /^\s*- \[.\] (\d+)(?=\s|$)/.exec(raw);
  return match ? Number(match[1]) : null;
};
export const fixtureTaskRows = lines => Task.itemsFrom(MASTER, lines.join("\n")).map(item => ({
  id: item.line + 1, task_id: fixtureTaskId(item.raw), parent: item.parent == null ? null : item.parent + 1,
  ...new TasksPluginLine(item.raw).dates,
}));
export function fixtureGroups(lines, before = []) {
  const groups = new Map(), roots = [];
  for (const row of fixtureTaskRows(lines)) {
    const group = new TaskGroup({ ...row, id: before.find(r => r.task_id === row.task_id)?.id });
    groups.set(row.id, group);
    (groups.get(row.parent)?.children ?? roots).push(group);
  }
  return roots;
}
export const activeLines = () => taskStore.tasks.map(task => (task.src.parent ? "    " : "") + task.line);
export const fixtureTaskItems = (path, text, ids) => Task.itemsFrom(path, text).map((item, index) =>
  ({ ...item, id: ids ? ids[index] : fixtureTaskId(item.raw) }));
export const setMaster = (text, ids) => { taskStore.masterItems = fixtureTaskItems(MASTER, text, ids); };
export const setTaskRecords = json => Object.assign(taskStore, TaskStore.fromRows(Object.entries(json).map(([id, record]) => ({ id: Number(id), ...record }))));

// Seed the shared task fields and only persist dated plans and history.
export function seedTasks(records = {}, text = "", rowIds) {
  return TaskOperations.transaction(tables => {
    for (const [id, record] of Object.entries(records)) {
      tables.setRecord(Number(id), { name: id, ...record });
      if (record.goal) Goal.insert().values({ key: record.goal, name: record.goal,
        task_id: Number(id), position: 0, is_deleted: true })
        .onConflictDoUpdate({ target: goals.key, set: { task_id: Number(id) } }).run();
    }
    let position = TaskOccurrence.all().length;
    const ids = new Map();

    for (const [index, item] of Task.itemsFrom(MASTER, text).entries()) {
      const task = new Task(item.raw);
      const id = (rowIds ? rowIds[index] : fixtureTaskId(item.raw)) ?? tables.addRecord({ name: task.words });
      const record = tables.record(id) ?? { name: String(id) };
      if (task.isOpen && task.rule) record.recurrence_rule = task.rule;
      tables.setRecord(id, record);
      const parent = ids.get(item.parent) ?? null;
      let raw = item.raw;
      if (task.isDone && !task.doneOn) raw += " [completion:: 2026-11-02]";
      if (task.isSkipped && !task.date) raw += " [due:: " + task.skippedOn + "]";
      const key = tables.insert({ ...new TasksPluginLine(raw).dates, task_id: id }, parent, position++);
      ids.set(item.line, key);
    }
    return true;
  }, ["tasks", "goals"]);
}
