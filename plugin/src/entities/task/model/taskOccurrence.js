// Ordered copies of task lines, with the original raw text, dates and archive history.
import { and, eq, isNull } from "drizzle-orm";
import { DbModel } from "#/shared/db/dbModel.js";
import { task_occurrences as occurrences } from "#/shared/db/tables.js";
import { MASTER } from "#/shared/config/paths.js";
import { Task } from "./task.js";

export class TaskOccurrence extends DbModel {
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

  static readAll(orm) {
    return orm.select().from(occurrences).where(eq(occurrences.is_archived, false))
      .orderBy(occurrences.position, occurrences.id).all();
  }


  static copies(orm, id, { includeArchived = false } = {}) {
    return orm.select().from(occurrences).where(and(
      id === null ? isNull(occurrences.task_id) : eq(occurrences.task_id, id),
      includeArchived ? undefined : eq(occurrences.is_archived, false),
    )).orderBy(occurrences.position, occurrences.id).all();
  }

  static items(rows) {
    return rows.map(row => ({
      id: row.task_id, path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: `occ:${row.id}`, raw: row.raw, status: row.status,
      text: row.raw.trimStart().replace(/^- \[.\] /, ""),
    }));
  }

  static update(orm, row, { raw, parent, archived }) {
    const task = new Task(raw);

    orm.update(occurrences).set({
      raw, parent, date: task.date, status: task.status, is_archived: archived,
    }).where(eq(occurrences.id, row.id)).run();
  }

}
