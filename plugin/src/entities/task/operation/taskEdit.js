// One task edit tracks the definitions and occurrences needed to undo that transaction.
import { ProjectStageTask } from "#/entities/project/@x/task.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import isEqual from "lodash/isEqual.js";
import { eq, gt, isNull, sql } from "drizzle-orm";
import {
  project_stage_tasks as memberships, tasks,
  task_occurrences as occurrences, task_subtasks as subtasks,
} from "#/shared/db/index.js";

import { TaskDefinition } from "../model/taskDefinition.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";
import { Task } from "../model/task.js";
import { TaskOperations } from "./task.js";

export class TaskEdit {
  static read(select) { return TaskDefinition.read(() => select(new TaskEdit())); }
  static transaction(change, scope = "tasks") {
    return TaskDefinition.transaction(() => change(new TaskEdit()), scope);
  }

  #recordsBefore = new Map();
  #rowsBefore = new Map();

  record(id) {
    const row = id && TaskOperations.show(id);

    if (!row) return undefined;
    const { id: _id, ...fields } = row;

    return fields;
  }

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  undo(checkProject) {
    const records = [...this.#recordsBefore].map(([id, before]) => [id, before, this.record(id)]);
    const rows = [...this.#rowsBefore].map(([id, before]) => [id, before, this.row(id)]);
    const signature = row => row &&
      [row.task_id, row.date, row.completed_on, row.skipped_on, row.parent];

    const restore = tables => {
      const changed = new Map(records.map(([id, before]) => [id, before]));

      for (const [id, before, after] of records) {
        if (!isEqual(tables.record(id), after)) return false;
        if (!before && (tables.referencedBy(id).some(owner =>
          !changed.has(owner) || changed.get(owner)?.subtasks?.includes(id))
          || checkProject && checkProject(id)
          || tables.copies(id)
            .some(row => !rows.some(([key]) => key === row.id)))) return false;
      }

      for (const [id, before, after] of rows) {
        if (before && !before.completed_on && !before.skipped_on && !changed.has(before.task_id)
          && tables.record(before.task_id)?.archived) return false;
        const current = tables.row(id);

        if (!isEqual(signature(current), signature(after))) return false;
        if (current && tables.children(id).some(row => !rows.some(([key]) => key === row.id)))
          return false;
      }

      for (const [id] of rows)
        TaskOccurrence.delete().where(eq(occurrences.id, id)).run();
      for (const [, before, after] of rows) {
        if (!before) continue;
        TaskOccurrence.insert().values({ ...before,
          position: after?.position ?? before.position }).run();
      }

      for (const [id, before] of records) tables.setRecord(id, before);
      return true;
    };

    let done = false;

    return async () => {
      if (done) return false;
      const restored = await TaskEdit.transaction(edit => done ? false : restore(edit));

      if (restored) done = true;
      return restored;
    };
  }

  referencedBy(child) {
    return TaskSubtask.select({ task_id: subtasks.task_id })
      .where(eq(subtasks.child_id, child)).all().map(row => row.task_id);
  }

  children(parent) {
    return TaskOccurrence.select({ id: occurrences.id })
      .where(parent === null ? isNull(occurrences.parent) : eq(occurrences.parent, parent)).all();
  }

  allRecords() {
    return Object.fromEntries(TaskOperations.index().map(({ id, ...fields }) =>
      [id, fields]));
  }

  addRecord(record) {
    const { id } = TaskDefinition.insert().values({ name: record.name })
      .returning({ id: tasks.id }).get();
    this.#recordsBefore.set(id, undefined);
    if (Object.keys(record).length > 1) this.setRecord(id, record);
    return id;
  }

  setRecord(id, record, before = this.record(id)) {
    if (!this.#recordsBefore.has(id)) this.#recordsBefore.set(id, before);
    TaskOperations.saveRecord(id, record, before);
  }

  // Native Tasks output only lives for the duration of an edit.
  insert({ raw, task_id }, parent, position, id = null) {
    const task = new Task(raw);
    const date = task.date, completed_on = task.doneOn, skipped_on = task.skippedOn;

    if (task.isOpen && !date) return null;
    if (task.isDone !== !!completed_on || task.isSkipped !== !!skipped_on)
      throw new Error("Task completion or skip date is missing");
    const fields = { task_id, parent, position, date, completed_on, skipped_on };

    if (id != null) {
      TaskOccurrence.updateTable().set(fields).where(eq(occurrences.id, id)).run();
      return id;
    }

    const row = TaskOccurrence.insert().values(fields).returning({ id: occurrences.id }).get();

    this.#rowsBefore.set(row.id, undefined);
    return row.id;
  }

  isProjectTask(id) {
    return !!ProjectStageTask.select({ id: memberships.id })
      .where(eq(memberships.task_id, id)).get();
  }

  canArchive(id, exceptParent = null) {
    const record = TaskDefinition.find(id);

    return record && !record.is_archived && !record.is_pool && !record.recurrence_rule
      && !this.isProjectTask(id)
      && !this.referencedBy(id).some(owner => owner !== exceptParent
        && !TaskDefinition.find(owner).is_archived)
      && !this.copies(id).some(row => !row.completed_on && !row.skipped_on
        && (exceptParent == null || !row.parent || this.row(row.parent)?.task_id !== exceptParent));
  }

  unlinkProjects(id) {
    ProjectStageTask.delete().where(eq(memberships.task_id, id)).run();
  }

  archiveIfUnused(id, withChildren = false) {
    if (!this.canArchive(id)) return;
    const record = this.record(id);

    this.setRecord(id, { ...record, archived: true }, record);
    if (withChildren) for (const child of record.subtasks ?? []) this.archiveIfUnused(child);
  }

  group(id) {
    let root = this.row(id);
    const visited = new Set();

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

  row(id) { return TaskOccurrence.find(id); }
  rows() { return TaskOccurrence.all(); }
  copies(id) { return TaskOccurrence.copies(id); }

  // The Tasks API uses indented lines. Derive only the selected family for this edit.
  lines(rows, records) {
    return rows.map(row => ({
      ...row, raw: (row.parent == null ? "" : "    ") + Task.nativeLine(row.task_id, row,
        row.parent == null ? records[row.task_id]?.recurrence_rule : null),
    }));
  }

  // Keep row identities when Tasks edits one occurrence or produces its next repeat. Match
  // unchanged copies and dates first, so the completed Friday retains its own id.
  replace(before, lines) {
    const position = before[0]?.position ?? (
      (TaskOccurrence.select({ position: occurrences.position })
        .orderBy(occurrences.position).limit(1).get()?.position ?? 0) - lines.length
    );
    const reusable = new Set(before);
    lines = lines.filter(({ raw }) => {
      const task = new Task(raw);

      return !task.isOpen || task.date;
    });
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
      if (!this.#rowsBefore.has(row.id)) this.#rowsBefore.set(row.id, this.row(row.id));
      if (reusable.has(row)) TaskOccurrence.delete().where(eq(occurrences.id, row.id)).run();
    }

    if (before.length && lines.length > before.length)
      TaskOccurrence.updateTable().set({
        position: sql`${occurrences.position} + ${lines.length - before.length}`,
      }).where(gt(occurrences.position, before.at(-1).position)).run();
    const parents = [], ids = [];

    for (const [i, row] of lines.entries()) {
      const indent = row.raw.length - row.raw.trimStart().length;

      while (parents.length && parents.at(-1).indent >= indent) parents.pop();
      const id = this.insert(row, parents.at(-1)?.id ?? null, position + i, chosen[i]?.id);

      if (id != null) { parents.push({ id, indent }); ids.push(id); }
    }

    return ids.map(id => this.row(id));
  }
}
