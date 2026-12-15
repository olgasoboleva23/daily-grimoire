import { TasksPluginLine } from "../model/tasksPluginLine.js";
// Merge task records, reorder siblings and move the areas changed by Settings.
import { t as tr } from "#/shared/i18n/index.js";
import { TaskStep } from "../model/taskStep.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { and, gt, isNull, eq, getTableColumns, inArray, ne, notExists, or, sql } from "drizzle-orm";
import {
  project_stage_tasks as memberships, task_occurrences as occurrences,
  goals, tasks, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { TaskDefinition } from "../model/taskDefinition.js";
import { Task } from "../model/task.js";
import { TaskUndo } from "./taskUndo.js";
import { ProjectStageTask } from "#/entities/project/@x/task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";

const fields = [
  "name", "area", "difficulty", "daytime", "sticker",
  "position", "current_variant", "after_id", "recurrence_rule",
];

export class TaskOperations extends RecordOperations {
  static read(select) { return TaskDefinition.read(() => select(new TaskOperations())); }
  static transaction(change, scope = "tasks") {
    return TaskDefinition.transaction(() => change(new TaskOperations()), scope);
  }

  changes = new TaskUndo();

  record(id) {
    const row = id && TaskOperations.show(id);

    if (!row) return undefined;
    const { id: _id, ...fields } = row;

    return fields;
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
    this.changes.records.set(id, undefined);
    if (Object.keys(record).length > 1) this.setRecord(id, record);
    return id;
  }

  setRecord(id, record, before = this.record(id)) {
    if (!this.changes.records.has(id)) this.changes.records.set(id, before);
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

    this.changes.rows.set(row.id, undefined);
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
      && !TaskOccurrence.copies(id).some(row => !row.completed_on && !row.skipped_on
        && (exceptParent == null || !row.parent
          || TaskOccurrence.find(row.parent)?.task_id !== exceptParent));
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
    let root = TaskOccurrence.find(id);
    const visited = new Set();

    while (root?.parent != null) {
      if (visited.has(root.id)) return [];
      visited.add(root.id);
      root = TaskOccurrence.find(root.parent);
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
      const row = TaskOccurrence.find(key);

      if (!row) continue;
      family.push(row);
      for (const child of this.children(key)) pending.push(child.id);
    }

    return family.sort((a, b) => a.position - b.position || a.id - b.id);
  }

  // The Tasks API uses indented lines. Derive only the selected family for this edit.
  lines(rows, records) {
    return rows.map(row => ({
      ...row, raw: (row.parent == null ? "" : "    ") + TasksPluginLine.format(row.task_id, row,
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
      if (!this.changes.rows.has(row.id))
        this.changes.rows.set(row.id, TaskOccurrence.find(row.id));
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

    return ids.map(id => TaskOccurrence.find(id));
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

    const rows = TaskDefinition.select({ ...getTableColumns(tasks), goal: goals.key })
      .leftJoin(goals, eq(goals.task_id, tasks.id)).where(byTask(tasks.id)).orderBy(tasks.id).all();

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
      if (row.is_archived) record.archived = true;

      results.set(row.id, record);
    }

    const children = TaskSubtask.select().where(byTask(subtasks.task_id))
      .orderBy(subtasks.task_id, subtasks.position).all();

    for (const row of children)
      (results.get(row.task_id).subtasks ??= []).push(row.child_id);

    if ([...results.values()].some(record => record.composition_mode === "steps")) {
      const ordered = TaskStep.select().where(byTask(steps.task_id))
        .orderBy(steps.task_id, steps.position).all();

      for (const { id, task_id, name, sticker } of ordered)
        (results.get(task_id).steps ??= []).push({ id, name,
          ...(sticker !== null && { sticker }) });
    }

    return [...results.values()];
  }

  // Free moved positions before assigning the new order: SQLite checks their uniqueness per row.
  static saveOrder(model, taskId, entries) {
    const { table } = model;
    const current = model.select().where(eq(table.task_id, taskId))
      .orderBy(table.position).all();
    const key = table === subtasks ? "child_id" : "id";
    const existing = new Map(current.map(row => [row[key], row]));
    const retained = new Set();
    const rows = entries.map(fields => {
      const before = existing.get(fields[key]);

      if (before && retained.has(before.id))
        throw new Error(tr("planning.tasks.duplicateComposition"));

      if (before) retained.add(before.id);
      return { fields, before };
    });

    const removed = current.filter(row => !retained.has(row.id)).map(row => row.id);

    if (removed.length) model.delete().where(inArray(table.id, removed)).run();
    const offset = Math.max(current.at(-1)?.position ?? -1, entries.length) + 1;

    const moved = rows.flatMap(({ before }, position) =>
      before && before.position !== position ? [before.id] : []);

    if (moved.length) {
      model.updateTable().set({ position: sql`${table.position} + ${offset}` })
        .where(inArray(table.id, moved)).run();
    }

    for (const [position, { fields, before }] of rows.entries()) {
      if (!before) {
        model.insert().values({ ...fields, task_id: taskId, position }).run();
        continue;
      }

      const changed = table === steps
        ? or(ne(steps.position, position), ne(steps.name, fields.name),
          sql`${steps.sticker} IS NOT ${fields.sticker}`)
        : ne(subtasks.position, position);

      model.updateTable().set({ ...fields, position })
        .where(and(eq(table.id, before.id), changed)).run();
    }
  }

  static saveRecord(id, record, before) {
    if (record == null) return TaskDefinition.delete().where(eq(tasks.id, id)).run();
    const row = {};

    for (const field of fields) row[field] = record[field] ?? null;
    row.is_pool = record.pool ?? null;

    row.composition_mode = record.composition_mode ?? "subtasks";
    row.variants = record.variants ?? [];
    row.is_archived = !!record.archived;

    const children = record.subtasks ?? [], orderedSteps = record.steps ?? [];

    if (before?.subtasks?.length && !children.length)
      TaskSubtask.delete().where(eq(subtasks.task_id, id)).run();
    if (before?.steps?.length && !orderedSteps.length)
      TaskStep.delete().where(eq(steps.task_id, id)).run();
    TaskDefinition.insert().values({ id, ...row })
      .onConflictDoUpdate({ target: tasks.id, set: row }).run();

    if (children.length && children !== before?.subtasks)
      this.saveOrder(TaskSubtask, id, children.map(child_id => ({ child_id })));
    if (orderedSteps.length && orderedSteps !== before?.steps)
      this.saveOrder(TaskStep, id, orderedSteps.map(({ id, name, sticker }) =>
        ({ id, name, sticker: sticker ?? null })));

    return true;
  }

  saveRecords = (patch, expected = null, tables = null) => {
    if (!tables) return TaskOperations.transaction(edit => this.saveRecords(patch, expected, edit));
    const editsLinks = Object.values(patch).some(change => change === null || change.subtasks);
    const ids = new Set([...Object.keys(patch), ...Object.keys(expected ?? {})]);
    const before = editsLinks ? tables.allRecords()
      : Object.fromEntries([...ids].map(id => [id, tables.record(Number(id))]));
    const all = { ...before };

    if (expected && Object.entries(expected).some(([id, rec]) =>
      !RecordOperations.matches(all[id], rec))) {
      this.say(tr("planning.tasks.recordChanged"));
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
        this.say(tr("planning.tasks.noNestedSubtasks"));
        return null;
      }

      if (p?.subtasks?.some(child => !all[child] ||
        (all[child].archived && !before[id]?.subtasks?.includes(child)) ||
        Task.contains(child, id, key => all[key])) ||
        (p === null && Object.values(all).some(rec => rec.subtasks?.includes(id)))) {
        this.say(tr("planning.tasks.invalidSubtasks"));
        return null;
      }
    }

    for (const key of Object.keys(patch)) tables.setRecord(Number(key), all[key], before[key]);
    return true;
  };

  moveAreas = moves => {
    if (!moves.size) return 0;
    const cases = [...moves].map(([from, to]) => sql`when ${from} then ${to}`);
    const children = TaskSubtask.select({ id: subtasks.child_id })
      .where(eq(subtasks.task_id, tasks.id));

    TaskDefinition.updateTable()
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
  moveAreas, reorderTasks, saveRecords,
} = new TaskOperations();
