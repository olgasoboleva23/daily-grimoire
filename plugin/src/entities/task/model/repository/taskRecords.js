import isEqual from "lodash/isEqual.js";
import { eq, getTableColumns } from "drizzle-orm";
import {
  goals, tasks, task_occurrences as occurrences, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/tables.js";
import { goalIdFor } from "#/shared/db/goalReference.js";

const fields = [
  "name", "area", "difficulty", "daytime", "sticker",
  "position", "current_variant", "after_id",
];

export function archivedOccurrences(orm) {
  const rows = orm.select().from(occurrences).where(eq(occurrences.is_archived, 1))
    .orderBy(occurrences.position, occurrences.id).all();
  const children = new Map();
  const families = new Map();

  for (const row of rows) {
    if (!children.has(row.parent)) children.set(row.parent, []);
    children.get(row.parent).push(row);
  }

  const family = root => [root, ...(children.get(root.id) ?? []).flatMap(family)];

  for (const root of children.get(null) ?? []) {
    if (!families.has(root.task_id)) families.set(root.task_id, []);
    families.get(root.task_id).push(family(root));
  }

  return families;
}

export function readTaskRecords(orm, id) {
  const byTask = column => id === undefined ? undefined : eq(column, id);
  const results = new Map();

  const rows = orm.select({ ...getTableColumns(tasks), goal: goals.key }).from(tasks)
    .leftJoin(goals, eq(goals.id, tasks.goal_id)).where(byTask(tasks.id)).orderBy(tasks.id).all();

  for (const row of rows) {
    const record = {};

    for (const field of fields) {
      const value = row[field];

      if (value !== null) record[field] = value;
    }

    if (row.goal !== null) record.goal = row.goal;
    if (row.is_pool !== null) record.pool = Boolean(row.is_pool);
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

    for (const { task_id, name, sticker } of ordered)
      (results.get(task_id).steps ??= []).push({ name, ...(sticker !== null && { sticker }) });
  }

  if ([...results.values()].some(record => record.archived)) {
    for (const [taskId, copies] of archivedOccurrences(orm)) {
      const record = results.get(taskId);

      if (record?.archived)
        record.archived = copies.map(rows => rows.map(row => row.raw).join("\n"));
    }
  }

  return Object.fromEntries(results);
}

export function writeTaskRecord(orm, id, record, before) {
  if (record == null) return orm.delete(tasks).where(eq(tasks.id, id)).run();
  const row = {};

  for (const field of fields) row[field] = record[field] ?? null;
  row.is_pool = record.pool == null ? null : Number(record.pool);
  row.goal_id = goalIdFor(orm, record.goal);

  row.composition_mode = record.composition_mode ?? "subtasks";
  row.variants = record.variants ?? [];
  row.is_archived = Number(Array.isArray(record.archived));

  const children = record.subtasks ?? [], orderedSteps = record.steps ?? [];
  const subtasksChanged = !isEqual(before?.subtasks ?? [], children);
  const stepsChanged = !isEqual(before?.steps ?? [], orderedSteps);

  if (subtasksChanged && before?.subtasks?.length)
    orm.delete(subtasks).where(eq(subtasks.task_id, id)).run();
  if (stepsChanged && before?.steps?.length)
    orm.delete(steps).where(eq(steps.task_id, id)).run();
  orm.insert(tasks).values({ id, ...row }).onConflictDoUpdate({ target: tasks.id, set: row }).run();

  if (subtasksChanged) {
    for (const [position, child_id] of children.entries())
      orm.insert(subtasks).values({ task_id: id, position, child_id }).run();
  }

  if (stepsChanged) {
    for (const [position, { name, sticker }] of orderedSteps.entries())
      orm.insert(steps).values({ task_id: id, position, name, sticker: sticker ?? null }).run();
  }

  return true;
}
