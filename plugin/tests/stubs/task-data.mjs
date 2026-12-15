import { parseNote } from "./noteLines.mjs";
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
export const fixtureTaskRows = lines => parseNote(MASTER, lines.join("\n")).map(item => ({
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
export const statusOf = item => item.isDone ? "x" : item.isSkipped ? "-" : " ";
export const lineOf = item => TasksPluginLine.format(item.taskId, item.record, item.rule);
export const activeLines = () => taskStore.occurrences.map(item =>
  (item.parentId ? "    " : "") + lineOf(item));

export const fixtureTaskItems = (path, text, ids) => parseNote(path, text ?? "")
  .filter(item => item.status !== null)
  .map((item, index) => ({ ...item, id: ids ? ids[index] : fixtureTaskId(item.raw) }));

export function fixtureItem({ status, text, line = 0, id, rec = {}, parent = null, pool }) {
  if (pool) return new Task({ ...rec, pool }, id);
  const parsed = new TasksPluginLine(`- [${status}] ${text}`);
  const task = new Task({ name: parsed.words, ...rec, recurrence_rule: parsed.rule }, id);
  const item = new TaskOccurrence({ id: line + 1, task_id: id, parent, date: parsed.date,
    completed_on: parsed.doneOn ?? (parsed.isDone ? parsed.date ?? "2026-11-02" : null),
    skipped_on: parsed.skippedOn ?? (parsed.isSkipped ? parsed.date ?? "2026-11-02" : null) }, task);
  if (item.isOpen && item.date) task.plan = item;
  return item;
}
export function fixtureCatalog({ tasks, records = [], poolLines = [] }) {
  const byId = new Map([...records].map(([id, record]) => [id, new Task(record, id)]));
  for (const item of tasks) {
    if (item.isOpen) byId.set(item.taskId, item.task);
  }
  for (const task of poolLines) byId.set(task.id, task);
  return [...byId.values()].filter(task => !task.isArchived);
}

export function fixtureOccurrences(items, records) {
  const definitions = new Map(records);
  const rows = items.map(item => {
    const record = definitions.get(item.id);
    const occurrence = fixtureItem({ ...item, rec: record, parent: item.parent == null ? null : item.parent + 1 });
    if (!record || occurrence.rule) definitions.set(item.id, occurrence.task.record);
    return occurrence.record;
  });
  return TaskStore.link(definitions, rows).occurrences;
}

export const setMaster = (text, ids) => {
  const items = fixtureTaskItems(MASTER, text, ids);
  taskStore.rows = fixtureOccurrences(items, taskStore.records).map(item => item.record);
  for (const item of items) {
    const rule = new TasksPluginLine(item.raw).rule;
    if (!taskStore.records.has(item.id)) taskStore.records.set(item.id, { name: new TasksPluginLine(item.raw).words });
    if (rule) taskStore.records.get(item.id).recurrence_rule = rule;
  }
};
export const setTaskRecords = json => {
  taskStore.records = new Map(Object.entries(json).map(([id, record]) => [Number(id), record]));
};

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

    for (const [index, item] of parseNote(MASTER, text).entries()) {
      const task = new TasksPluginLine(item.raw);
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
