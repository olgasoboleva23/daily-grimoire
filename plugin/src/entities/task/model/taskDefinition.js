import isEqual from "lodash/isEqual.js";
import { eq, getTableColumns, inArray } from "drizzle-orm";
import {
  goals, tasks, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/tables.js";
import { DbModel } from "#/shared/db/dbModel.js";
import { TaskOccurrence } from "./taskOccurrence.js";

const fields = [
  "name", "area", "difficulty", "daytime", "sticker",
  "position", "current_variant", "after_id",
];

export class TaskDefinition extends DbModel {
  static scope = "tasks";
  static table = tasks;

  static find(id, transaction) {
    return this.read(orm => this.readAll(orm, id)[0], transaction);
  }

  static goalIdFor(transaction, key) {
    if (key == null) return null;
    const row = transaction.select({ id: goals.id }).from(goals).where(eq(goals.key, key)).get();

    // A task may retain its permanent key after the dashboard goal has been removed.
    return row?.id ?? transaction.insert(goals)
      .values({ key, name: key, position: 0, is_deleted: true })
      .returning({ id: goals.id }).get().id;
  }

  static readAll(orm, id) {
    const byTask = column => id === undefined ? undefined : eq(column, id);
    const results = new Map();

    const rows = orm.select({ ...getTableColumns(tasks), goal: goals.key }).from(tasks)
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

    const children = orm.select().from(subtasks).where(byTask(subtasks.task_id))
      .orderBy(subtasks.task_id, subtasks.position).all();

    for (const row of children)
      (results.get(row.task_id).subtasks ??= []).push(row.child_id);

    if ([...results.values()].some(record => record.composition_mode === "steps")) {
      const ordered = orm.select().from(steps).where(byTask(steps.task_id))
        .orderBy(steps.task_id, steps.position).all();

      for (const { id, task_id, name, sticker } of ordered)
        (results.get(task_id).steps ??= []).push({ id, name,
          ...(sticker !== null && { sticker }) });
    }

    if ([...results.values()].some(record => record.archived)) {
      for (const [taskId, copies] of TaskOccurrence.archived(orm)) {
        const record = results.get(taskId);

        if (record?.archived)
          record.archived = copies.map(rows => rows.map(row => row.raw).join("\n"));
      }
    }

    return [...results.values()];
  }

  // Free moved positions before assigning the new order: SQLite checks their uniqueness per row.
  static saveOrder(transaction, table, taskId, entries) {
    const current = transaction.select().from(table).where(eq(table.task_id, taskId))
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

    if (removed.length) transaction.delete(table).where(inArray(table.id, removed)).run();
    const offset = Math.max(current.at(-1)?.position ?? -1, entries.length) + 1;

    for (const [position, { before }] of rows.entries()) {
      if (before && before.position !== position)
        transaction.update(table).set({ position: offset + position })
          .where(eq(table.id, before.id)).run();
    }

    for (const [position, { fields, before }] of rows.entries()) {
      if (!before) transaction.insert(table).values({ ...fields, task_id: taskId, position }).run();
      else if (before.position !== position
        || Object.keys(fields).some(key => fields[key] !== before[key]))
        transaction.update(table).set({ ...fields, position }).where(eq(table.id, before.id)).run();
    }
  }

  static save(transaction, id, record, before) {
    if (record == null) return transaction.delete(tasks).where(eq(tasks.id, id)).run();
    const row = {};

    for (const field of fields) row[field] = record[field] ?? null;
    row.is_pool = record.pool ?? null;
    row.goal_id = this.goalIdFor(transaction, record.goal);

    row.composition_mode = record.composition_mode ?? "subtasks";
    row.variants = record.variants ?? [];
    row.is_archived = Array.isArray(record.archived);

    const children = record.subtasks ?? [], orderedSteps = record.steps ?? [];
    const subtasksChanged = !isEqual(before?.subtasks ?? [], children);
    const stepsChanged = !isEqual(before?.steps ?? [], orderedSteps);

    if (subtasksChanged && !children.length)
      transaction.delete(subtasks).where(eq(subtasks.task_id, id)).run();
    if (stepsChanged && !orderedSteps.length)
      transaction.delete(steps).where(eq(steps.task_id, id)).run();
    transaction.insert(tasks).values({ id, ...row })
      .onConflictDoUpdate({ target: tasks.id, set: row }).run();

    if (subtasksChanged && children.length)
      this.saveOrder(transaction, subtasks, id, children.map(child_id => ({ child_id })));
    if (stepsChanged && orderedSteps.length)
      this.saveOrder(transaction, steps, id, orderedSteps.map(({ id, name, sticker }) =>
        ({ id, name, sticker: sticker ?? null })));

    return true;
  }
}
