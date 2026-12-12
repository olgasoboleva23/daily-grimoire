// Merge task records, reorder siblings and move the areas changed by Settings.
import { TaskStep } from "../model/taskStep.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { Goal } from "#/entities/goal/@x/task.js";
import { and, eq, getTableColumns, inArray, isNull, ne, notExists, or, sql } from "drizzle-orm";
import {
  goals, tasks, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { TaskDefinition } from "../model/taskDefinition.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { Task } from "../model/task.js";
import { TaskEdit } from "./taskEdit.js";

const fields = [
  "name", "area", "difficulty", "daytime", "sticker",
  "position", "current_variant", "after_id",
];

export class TaskOperations extends RecordOperations {
  static goalIdFor(key) {
    if (key == null) return null;
    const row = Goal.select({ id: goals.id }).from(goals).where(eq(goals.key, key)).get();

    // A task may retain its permanent key after the dashboard goal has been removed.
    return row?.id ?? Goal.insert(goals)
      .values({ key, name: key, position: 0, is_deleted: true })
      .returning({ id: goals.id }).get().id;
  }

  static index() {
    return TaskDefinition.read(() => TaskOperations.#rows());
  }

  static show(id) {
    return TaskDefinition.read(() => TaskOperations.#rows(id)[0]);
  }

  static #rows(id = undefined) {
    const byTask = column => id === undefined ? undefined : eq(column, id);
    const results = new Map();

    const rows = TaskDefinition.select({ ...getTableColumns(tasks), goal: goals.key }).from(tasks)
      .leftJoin(goals, eq(goals.id, tasks.goal_id)).where(byTask(tasks.id)).orderBy(tasks.id).all();

    for (const row of rows) {
      const record = { id: row.id };

      for (const field of fields) {
        const value = row[field];

        if (value !== null) record[field] = value;
      }

      if (row.goal !== null) record.goal = row.goal;
      if (row.is_pool !== null) record.pool = row.is_pool;
      const variants = row.variants;

      if (row.composition_mode === "steps") record.composition_mode = "steps";
      if (variants.length) record.variants = variants;
      if (row.is_archived) record.archived = [];

      results.set(row.id, record);
    }

    const children = TaskSubtask.select().from(subtasks).where(byTask(subtasks.task_id))
      .orderBy(subtasks.task_id, subtasks.position).all();

    for (const row of children)
      (results.get(row.task_id).subtasks ??= []).push(row.child_id);

    if ([...results.values()].some(record => record.composition_mode === "steps")) {
      const ordered = TaskStep.select().from(steps).where(byTask(steps.task_id))
        .orderBy(steps.task_id, steps.position).all();

      for (const { id, task_id, name, sticker } of ordered)
        (results.get(task_id).steps ??= []).push({ id, name,
          ...(sticker !== null && { sticker }) });
    }

    if ([...results.values()].some(record => record.archived)) {
      for (const [taskId, copies] of TaskOccurrence.archived()) {
        const record = results.get(taskId);

        if (record?.archived)
          record.archived = copies.map(rows => rows.map(row => row.raw).join("\n"));
      }
    }

    return [...results.values()];
  }

  // Free moved positions before assigning the new order: SQLite checks their uniqueness per row.
  static saveOrder(model, taskId, entries) {
    const { table } = model;
    const current = model.select().from(table).where(eq(table.task_id, taskId))
      .orderBy(table.position).all();
    const key = table === subtasks ? "child_id" : "id";
    const existing = new Map(current.map(row => [row[key], row]));
    const retained = new Set();
    const rows = entries.map(fields => {
      const before = existing.get(fields[key]);

      if (before && retained.has(before.id)) throw new Error("Duplicate task composition row");

      if (before) retained.add(before.id);
      return { fields, before };
    });

    const removed = current.filter(row => !retained.has(row.id)).map(row => row.id);

    if (removed.length) model.delete(table).where(inArray(table.id, removed)).run();
    const offset = Math.max(current.at(-1)?.position ?? -1, entries.length) + 1;

    const moved = rows.flatMap(({ before }, position) =>
      before && before.position !== position ? [before.id] : []);

    if (moved.length) {
      model.updateTable(table).set({ position: sql`${table.position} + ${offset}` })
        .where(inArray(table.id, moved)).run();
    }

    for (const [position, { fields, before }] of rows.entries()) {
      if (!before) {
        model.insert(table).values({ ...fields, task_id: taskId, position }).run();
        continue;
      }

      const changed = table === steps
        ? or(ne(steps.position, position), ne(steps.name, fields.name),
          sql`${steps.sticker} IS NOT ${fields.sticker}`)
        : ne(subtasks.position, position);

      model.updateTable(table).set({ ...fields, position })
        .where(and(eq(table.id, before.id), changed)).run();
    }
  }

  static saveRecord(id, record, before) {
    if (record == null) return TaskDefinition.delete(tasks).where(eq(tasks.id, id)).run();
    const row = {};

    for (const field of fields) row[field] = record[field] ?? null;
    row.is_pool = record.pool ?? null;
    row.goal_id = this.goalIdFor(record.goal);

    row.composition_mode = record.composition_mode ?? "subtasks";
    row.variants = record.variants ?? [];
    row.is_archived = Array.isArray(record.archived);

    const children = record.subtasks ?? [], orderedSteps = record.steps ?? [];

    if (before?.subtasks?.length && !children.length)
      TaskSubtask.delete(subtasks).where(eq(subtasks.task_id, id)).run();
    if (before?.steps?.length && !orderedSteps.length)
      TaskStep.delete(steps).where(eq(steps.task_id, id)).run();
    TaskDefinition.insert(tasks).values({ id, ...row })
      .onConflictDoUpdate({ target: tasks.id, set: row }).run();

    if (children.length && children !== before?.subtasks)
      this.saveOrder(TaskSubtask, id, children.map(child_id => ({ child_id })));
    if (orderedSteps.length && orderedSteps !== before?.steps)
      this.saveOrder(TaskStep, id, orderedSteps.map(({ id, name, sticker }) =>
        ({ id, name, sticker: sticker ?? null })));

    return true;
  }

  saveRecords = (patch, expected = null, tables = null) => {
    if (!tables) return TaskEdit.transaction(edit => this.saveRecords(patch, expected, edit));
    const editsLinks = Object.values(patch).some(change => change === null || change.subtasks);
    const ids = new Set([...Object.keys(patch), ...Object.keys(expected ?? {})]);
    const before = editsLinks ? tables.allRecords()
      : Object.fromEntries([...ids].map(id => [id, tables.record(Number(id))]));
    const all = { ...before };

    if (expected && Object.entries(expected).some(([id, rec]) =>
      !RecordOperations.matches(all[id], rec))) {
      this.say("task record changed, try again");
      return null;
    }

    for (const [id, p] of Object.entries(patch)) {
      if (p === null) delete all[id];
      else all[id] = { ...all[id], ...p };
    }

    for (const [key, p] of Object.entries(patch)) {
      const id = Number(key);
      const added = p?.subtasks?.filter(child => !before[id]?.subtasks?.includes(child));

      if (added?.length && (added.some(child => all[child]?.subtasks?.length)
        || Object.values(all).some(r => r.subtasks?.includes(id)))) {
        this.say("Для подзадачи нельзя создавать подзадачи");
        return null;
      }

      if (p?.subtasks?.some(child => !all[child] ||
        (all[child].archived && !before[id]?.subtasks?.includes(child)) ||
        Task.contains(child, id, key => all[key])) ||
        (p === null && Object.values(all).some(rec => rec.subtasks?.includes(id)))) {
        this.say("Проверьте подзадачи: связь изменилась или образует круг.");
        return null;
      }
    }

    for (const key of Object.keys(patch)) tables.setRecord(Number(key), all[key], before[key]);
    return true;
  };

  // The goal and its changed links share a transaction. Leave every other task field alone.
  changeGoalLinks = changes => {
    for (const { id, from, to } of changes) {
      const fromId = TaskOperations.goalIdFor(from);
      const toId = TaskOperations.goalIdFor(to);
      const updated = TaskDefinition.updateTable(tasks).set({ goal_id: toId }).where(and(
        eq(tasks.id, id),
        fromId === null ? isNull(tasks.goal_id) : eq(tasks.goal_id, fromId),
        to ? eq(tasks.is_archived, false) : undefined,
      )).returning({ id: tasks.id }).get();

      if (!updated || (to && from && from !== to))
        return this.say("Связь задачи изменилась. Откройте цель заново.");
    }

    return true;
  };

  moveAreas = moves => {
    if (!moves.size) return 0;
    const cases = [...moves].map(([from, to]) => sql`when ${from} then ${to}`);
    const children = TaskSubtask.select({ id: subtasks.child_id }).from(subtasks)
      .where(eq(subtasks.task_id, tasks.id));

    TaskDefinition.updateTable(tasks)
      .set({ area: sql`case ${tasks.area} ${sql.join(cases, sql` `)} end` })
      .where(and(inArray(tasks.area, [...moves.keys()]), notExists(children))).run();
    return TaskDefinition.changedRows();
  };

  reorderTasks = (siblings, t, to, after) => {
    const target = siblings.indexOf(to);

    if (target < 0) return;
    siblings.splice(target + (after ? 1 : 0), 0, t);
    const order = siblings.map((item, position) => [item.id, { position }]);

    return this.saveRecords(Object.fromEntries(order));
  };
}

export const {
  changeGoalLinks, moveAreas, reorderTasks, saveRecords,
} = new TaskOperations();
