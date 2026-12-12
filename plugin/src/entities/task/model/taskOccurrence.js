// Ordered copies of task lines, with the original raw text, dates and archive history.
import { and, eq, isNull } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { task_occurrences as occurrences } from "#/shared/db/tables.js";
import { Task } from "./task.js";

export class TaskOccurrence extends RecordModel {
  static table = occurrences;
  static scope = "tasks";
  static archived(orm) {
    const rows = orm.select().from(occurrences).where(eq(occurrences.is_archived, true))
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

  static all(transaction = undefined) {
    return this.read(orm => orm.select().from(occurrences).where(eq(occurrences.is_archived, false))
      .orderBy(occurrences.position, occurrences.id).all(), transaction);
  }

  static copies(orm, id, { includeArchived = false } = {}) {
    return orm.select().from(occurrences).where(and(
      id === null ? isNull(occurrences.task_id) : eq(occurrences.task_id, id),
      includeArchived ? undefined : eq(occurrences.is_archived, false),
    )).orderBy(occurrences.position, occurrences.id).all();
  }

  static update(orm, row, { raw, parent, archived }) {
    const task = new Task(raw);

    orm.update(occurrences).set({
      raw, parent, date: task.date, status: task.status, is_archived: archived,
    }).where(eq(occurrences.id, row.id)).run();
  }
}
