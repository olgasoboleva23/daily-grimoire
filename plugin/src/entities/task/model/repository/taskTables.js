// Each dated or undated occurrence keeps its own key and parent occurrence.
import isEqual from "lodash/isEqual.js";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import {
  tasks, task_occurrences as occurrences, task_subtasks as subtasks,
} from "#/shared/db/tables.js";
import { MASTER } from "#/shared/config/paths.js";
import { archivedOccurrences, readTaskRecords, writeTaskRecord } from "./taskRecords.js";
import { Task } from "../task.js";

export class TaskTables {
  constructor({ orm }) { this.orm = orm; }

  #recordsBefore = new Map();
  #rowsBefore = new Map();

  record(id) { return id ? readTaskRecords(this.orm, id)[id] : undefined; }

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  undo(checkProject) {
    const records = [...this.#recordsBefore].map(([id, before]) => [id, before, this.record(id)]);
    const rows = [...this.#rowsBefore].map(([id, before]) => [id, before, this.row(id)]);
    const signature = row => row && [row.task_id, row.raw, row.parent, row.is_archived];

    return tables => {
      const changed = new Map(records.map(([id, before]) => [id, before]));

      for (const [id, before, after] of records) {
        if (!isEqual(tables.record(id), after)) return false;
        if (!before && (tables.referencedBy(id).some(owner =>
          !changed.has(owner) || changed.get(owner)?.subtasks?.includes(id))
          || checkProject && checkProject(id, tables.orm)
          || tables.copies(id, { includeArchived: true })
            .some(row => !rows.some(([key]) => key === row.id)))) return false;
      }

      for (const [id, before, after] of rows) {
        if (before?.status === " " && tables.record(before.task_id)?.archived) return false;
        const current = tables.row(id);

        if (!isEqual(signature(current), signature(after))) return false;
        if (current && tables.children(id).some(row => !rows.some(([key]) => key === row.id)))
          return false;
      }

      for (const [id] of rows)
        tables.orm.delete(occurrences).where(eq(occurrences.id, id)).run();
      for (const [, before, after] of rows) {
        if (!before) continue;
        tables.insert(before, before.parent, after?.position ?? before.position, before.id);
      }

      for (const [id, before] of records) tables.setRecord(id, before);
      return true;
    };
  }

  referencedBy(child) {
    return this.orm.select({ task_id: subtasks.task_id }).from(subtasks)
      .where(eq(subtasks.child_id, child)).all().map(row => row.task_id);
  }

  children(parent) {
    return this.orm.select({ id: occurrences.id }).from(occurrences)
      .where(parent === null ? isNull(occurrences.parent) : eq(occurrences.parent, parent)).all();
  }

  allRecords() { return readTaskRecords(this.orm); }

  addRecord(record = {}) {
    const { id } = this.orm.insert(tasks).values({}).returning({ id: tasks.id }).get();
    this.#recordsBefore.set(id, undefined);
    if (Object.keys(record).length) this.setRecord(id, record);
    return id;
  }

  setRecord(id, record) {
    const before = this.record(id);

    if (!this.#recordsBefore.has(id)) this.#recordsBefore.set(id, before);
    writeTaskRecord(this.orm, id, record, before);
  }

  editRecords(change) {
    const before = this.allRecords();
    const next = change(structuredClone(before));

    if (!next) return false;
    for (const id of new Set([...Object.keys(before), ...Object.keys(next)]))
      if (!isEqual(before[id], next[id])) this.setRecord(Number(id), next[id]);
    return true;
  }

  rows() {
    return this.orm.select().from(occurrences).where(eq(occurrences.is_archived, 0))
      .orderBy(occurrences.position, occurrences.id).all();
  }

  row(id) { return this.orm.select().from(occurrences).where(eq(occurrences.id, id)).get(); }

  archivedCopies(id) { return archivedOccurrences(this.orm).get(id) ?? []; }

  insert({ raw, task_id }, parent, position, id = null) {
    const task = new Task(raw);

    const { key } = this.orm.insert(occurrences).values({
      id, task_id, parent, position, raw,
      date: task.date, status: task.status,
    }).returning({ key: occurrences.id }).get();

    if (!this.#rowsBefore.has(key)) this.#rowsBefore.set(key, undefined);
    return key;
  }

  copies(id, { includeArchived = false } = {}) {
    return this.orm.select().from(occurrences).where(and(
      id === null ? isNull(occurrences.task_id) : eq(occurrences.task_id, id),
      includeArchived ? undefined : eq(occurrences.is_archived, 0),
    )).orderBy(occurrences.position, occurrences.id).all();
  }

  updateOccurrence(row, { raw, parent, archived }) {
    const task = new Task(raw);

    this.orm.update(occurrences).set({
      raw, parent, date: task.date, status: task.status, is_archived: Number(archived),
    }).where(eq(occurrences.id, row.id)).run();
  }

  items(rows = this.rows()) {
    return rows.map(row => ({
      id: row.task_id, path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: `occ:${row.id}`, raw: row.raw, status: row.status,
      text: row.raw.trimStart().replace(/^- \[.\] /, ""),
    }));
  }

  group(id) {
    let root = this.row(id);
    const visited = new Set();

    if (root?.is_archived) return [];
    while (root?.parent != null) {
      if (visited.has(root.id)) return [];
      visited.add(root.id);
      root = this.row(root.parent);
    }

    return root ? this.descendants(root.id) : [];
  }

  descendants(id) {
    const family = [], pending = [id];
    const visited = new Set();

    while (pending.length) {
      const key = pending.pop();

      if (visited.has(key)) continue;
      visited.add(key);
      const row = this.row(key);

      if (!row) continue;
      family.push(row);
      for (const child of this.children(key)) pending.push(child.id);
    }

    return family.sort((a, b) => a.position - b.position || a.id - b.id);
  }

  // Keep row identities when Tasks edits one occurrence or produces its next repeat. Match
  // unchanged copies and dates first, so the completed Friday retains its own id.
  replace(before, lines) {
    const position = before[0]?.position ?? (
      (this.orm.select({ position: occurrences.position }).from(occurrences)
        .orderBy(occurrences.position).limit(1).get()?.position ?? 0) - lines.length
    );
    const reusable = new Set(before);
    const tasks = lines.map(({ raw, task_id }) => new Task(raw, { id: task_id }));
    const chosen = new Array(lines.length);

    for (const matches of [
      (row, task) => row.task_id === task.id && row.raw === task.line,
      (row, task) => row.task_id === task.id && row.date === task.date,
      (row, task) => row.task_id === task.id,
    ]) tasks.forEach((task, i) => {
      if (chosen[i]) return;
      const row = [...reusable].find(r => matches(r, task));

      if (row) { chosen[i] = row; reusable.delete(row); }
    });
    for (const row of before) {
      if (!this.#rowsBefore.has(row.id)) this.#rowsBefore.set(row.id, row);
      this.orm.delete(occurrences).where(eq(occurrences.id, row.id)).run();
    }

    if (before.length && lines.length > before.length)
      this.orm.update(occurrences).set({
        position: sql`${occurrences.position} + ${lines.length - before.length}`,
      }).where(gt(occurrences.position, before.at(-1).position)).run();
    const parents = [], ids = [];

    for (const [i, row] of lines.entries()) {
      const indent = row.raw.length - row.raw.trimStart().length;

      while (parents.length && parents.at(-1).indent >= indent) parents.pop();
      const id = this.insert(row, parents.at(-1)?.id ?? null, position + i, chosen[i]?.id);
      parents.push({ id, indent }); ids.push(id);
    }

    return ids.map(id => this.row(id));
  }
}
