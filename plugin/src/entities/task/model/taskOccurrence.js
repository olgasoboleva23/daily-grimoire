// Ordered copies of task lines, with the original raw text, dates and archive history.
import { and, eq, isNull } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { task_occurrences as occurrences } from "#/shared/db/tables.js";
import { Task } from "./task.js";

export class TaskOccurrence extends RecordModel {
  static table = occurrences;
  static scope = "tasks";
  static archived() {
    return this.read(() => {
      const rows = this.select().from(occurrences).where(eq(occurrences.is_archived, true))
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
    });
  }

  static all() {
    return this.read(() => this.select().from(occurrences).where(eq(occurrences.is_archived, false))
      .orderBy(occurrences.position, occurrences.id).all());
  }

  static copies(id, { includeArchived = false } = {}) {
    return this.read(() => this.select().from(occurrences).where(and(
      id === null ? isNull(occurrences.task_id) : eq(occurrences.task_id, id),
      includeArchived ? undefined : eq(occurrences.is_archived, false),
    )).orderBy(occurrences.position, occurrences.id).all());
  }

  static update(row, { raw, parent, archived }) {
    const task = new Task(raw);

    return super.update(row.id, {
      raw, parent, date: task.date, status: task.status, is_archived: archived,
    });
  }
}
