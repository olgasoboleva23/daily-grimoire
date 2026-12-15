// Read task definitions and change their calendar dates and composition in one transaction.
import { t as tr } from "#/shared/i18n/index.js";
import { TaskStep } from "../model/taskStep.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { and, gt, isNull, eq, getTableColumns, inArray, ne, notExists, or, sql } from "drizzle-orm";
import {
  project_stage_tasks as memberships, task_occurrences as occurrences,
  goals, tasks, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { Task } from "../model/task.js";
import { TaskUndo } from "./taskUndo.js";
import { ProjectStageTask } from "#/entities/project/@x/task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";

import { todayYmd } from "#/shared/lib/dates.js";
import { TasksUnavailable } from "#/shared/host/index.js";
import { TaskGroup } from "../model/taskGroup.js";
import { VariantProblem } from "../model/variant.js";
import { TasksPluginLine } from "../model/tasksPluginLine.js";
import { changeSubtasks } from "./subtasks.js";

const fields = [
  "name", "area", "difficulty", "daytime", "sticker",
  "position", "current_variant", "after_id", "recurrence_rule",
];

export class TaskOperations extends RecordOperations {
  static read(select) { return Task.read(() => select(new TaskOperations())); }
  static transaction(change, scope = "tasks") {
    return Task.transaction(() => change(new TaskOperations()), scope);
  }

  changes = new TaskUndo(this);

  static schedule(target, date, done = false, today = undefined) {
    const item = target.isPool ? target : target.plan ?? target;

    if (done && item.isRecurring && item.isOpen)
      return this.complete(item, { day: date, today: today ?? todayYmd() });

    return this.transaction(action => action.change(item, row => {
      if (done) return [{ date: row.date, completed_on: date, skipped_on: null }];
      return this.move(row, [{ date, completed_on: null, skipped_on: null }], today);
    }));
  }

  static move(row, dates, today = undefined) {
    const [next] = dates;

    if (dates.length !== 1 || !row.date || row.completed_on || row.skipped_on
      || !next.date || next.completed_on || next.skipped_on
      || next.date === row.date) return dates;
    const day = today ?? todayYmd();

    return row.date > day ? dates : [next, { date: row.date, skipped_on: day }];
  }

  static unschedule(item) {
    if (!item?.isOpen || !item.id) return false;
    return this.transaction(action => action.change(item, () => []));
  }

  static pauseOrResume(target, today) {
    const item = target.plan ?? target;

    return this.transaction(action => action.change(item, row => {
      if (target.isPaused) return [{ date: target.firstDay(today) ?? today }];
      return row.date > today ? [] : [{ date: row.date, skipped_on: today }];
    }));
  }

  static complete(target, { day = null, today = null, api = undefined, skip = false } = {}) {
    return this.transaction(action => action.change(target, (row, rule) => {
      const result = TasksPluginLine.toggle(row, rule, api);
      let updated = result;

      if (skip) updated = TasksPluginLine.skipLines(result, target.isOverdue(today) ? today : null);
      else if (day) updated = TasksPluginLine.backdateDone(result, day, today);
      return TasksPluginLine.parse(updated).map(item => item.dates);
    }, {}, { skip }));
  }

  // Read the selected family before running the action. A panel card without a plan has
  // only a task ID. A Pool card can create another plan even when it already has one.
  change(target, apply, patch = {}, { expected, isProjectTask, skip = false } = {}) {
    const task = target.task ?? target;
    const id = task.id;
    const occurrence = target instanceof TaskOccurrence ? target : task.isPool ? null : task.plan;
    const family = occurrence ? this.group(occurrence.id) : [];
    const index = family.findIndex(row => row.id === occurrence?.id);
    const row = occurrence ? family[index] : { task_id: id, date: null };
    const record = this.record(id);
    const changed = () => this.say(tr("planning.tasks.recordChanged"));

    if (!record || !row || row.task_id !== id) return changed();
    if (expected && !RecordOperations.matches(record, expected.record)) return changed();
    if (occurrence) {
      if (!occurrence.matches(row) || (row.parent == null && task.rule !==
        (record.recurrence_rule ?? null))
        || task.currentVariant !== new Task(record, id).currentVariant)
        return changed();
    } else if (!RecordOperations.matches(record, task.record) || (!record.pool &&
      TaskOccurrence.copies(id).some(copy => !copy.completed_on && !copy.skipped_on)))
      return changed();

    const open = !row.completed_on && !row.skipped_on;

    try {
      const output = apply(row, row.parent == null ? task.rule : null);

      if (record.archived && (open || output.some(r => !r.completed_on && !r.skipped_on)))
        throw new VariantProblem(tr("planning.tasks.restoreFirst"));

      const updated = new Task({ ...record, ...patch }, id);
      const patches = {};
      const copies = open && updated.variants.length && updated.isRecurring
        ? TaskOccurrence.copies(id).filter(r => r.id !== row.id && r.parent == null) : [];
      const next = open ? updated.nextVariantAfter(output, copies) : null;
      const records = family.length > 1 || updated.record.subtasks?.length
        ? this.allRecords() : {};

      records[id] = updated.record;
      const rotate = key => {
        const value = new Task(records[key], key);

        if (!value.variants.length) return;
        const pos = value.variants.indexOf(value.currentVariant);

        if (pos < 0) throw new VariantProblem(tr("planning.tasks.chooseVariant"));
        patches[key] = { current_variant: value.variants[(pos + 1) % value.variants.length] };
      };

      if (next !== null) patch.current_variant = next;
      else if (row.parent != null && open && output.some(r => r.completed_on)) rotate(id);
      const { groups, completed } = occurrence
        ? changeSubtasks(family, index, output, records, {
          unlinkChildren: patch.composition_mode && record.subtasks?.length
            && !updated.record.subtasks?.length,
          sync: "subtasks" in patch && !RecordOperations.matches(patch.subtasks, record.subtasks),
          skip,
        })
        : { groups: output.map(dates => TaskGroup.fromRecord(dates, id, records)), completed: [] };

      completed.forEach(rotate);
      const saved = this.replace(family, groups);

      if (Object.keys(patch).length) patches[id] = { ...patches[id], ...patch };
      if (Object.keys(patches).length && !this.saveRecords(patches)) return false;
      if (open) {
        const alreadyDone = new Set(family.filter(r => r.completed_on).map(r => r.id));

        for (const copy of saved)
          if (copy.completed_on && !alreadyDone.has(copy.id))
            this.archiveIfUnused(copy.task_id, true);
      }

      return this.changes.capture(isProjectTask);
    } catch (error) {
      if (!(error instanceof VariantProblem || error instanceof TasksUnavailable)) throw error;
      return this.say(error.message);
    }
  }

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
    const { id } = Task.insert().values({ name: record.name })
      .returning({ id: tasks.id }).get();
    this.changes.records.set(id, undefined);
    if (Object.keys(record).length > 1) this.setRecord(id, record);
    return id;
  }

  setRecord(id, record, before = this.record(id)) {
    if (!this.changes.records.has(id)) this.changes.records.set(id, before);
    TaskOperations.saveRecord(id, record, before);
  }

  insert({ task_id, date, completed_on = null, skipped_on = null }, parent, position, id = null) {
    if (!date && !completed_on) return null;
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
    const record = Task.find(id);

    return record && !record.is_archived && !record.is_pool && !record.recurrence_rule
      && !this.isProjectTask(id)
      && !this.referencedBy(id).some(owner => owner !== exceptParent
        && !Task.find(owner).is_archived)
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

  // A move can produce both the original day's skip and another plan. Keep the old
  // occurrence ID on its original date. A fresh repeat always gets its own ID.
  replace(before, groups) {
    const entries = groups.flatMap(group => group.flatten());
    const position = before[0]?.position ?? (
      (TaskOccurrence.select({ position: occurrences.position })
        .orderBy(occurrences.position).limit(1).get()?.position ?? 0) - entries.length
    );
    const reusable = new Map(before.map(row => [row.id, row]));
    const chosen = new Map();

    for (const sameDate of [true, false]) {
      for (const { row } of entries) {
        const original = reusable.get(row.id);

        if (!original || (sameDate && original.date !== row.date)) continue;
        chosen.set(row, row.id);
        reusable.delete(row.id);
      }
    }

    for (const row of before) {
      if (!this.changes.rows.has(row.id)) this.changes.rows.set(row.id, row);
      if (reusable.has(row.id)) TaskOccurrence.delete().where(eq(occurrences.id, row.id)).run();
    }

    if (before.length && entries.length > before.length)
      TaskOccurrence.updateTable().set({
        position: sql`${occurrences.position} + ${entries.length - before.length}`,
      }).where(gt(occurrences.position, before.at(-1).position)).run();
    const saved = new Map();

    for (const [i, { row, parent }] of entries.entries()) {
      const id = this.insert(row, saved.get(parent) ?? null, position + i, chosen.get(row));
      saved.set(row, id);
    }

    return [...saved.values()].map(id => TaskOccurrence.find(id));
  }

  static calendar() {
    return Task.read(() => ({
      records: new Map(TaskOperations.index().map(({ id, ...record }) => [id, record])),
      rows: TaskOccurrence.all(),
    }));
  }

  static index() {
    return Task.read(() => TaskOperations.#rows());
  }

  static show(id) {
    return Task.read(() => TaskOperations.#rows(id)[0]);
  }

  static #rows(id = undefined) {
    const byTask = column => id === undefined ? undefined : eq(column, id);
    const results = new Map();

    const rows = Task.select({ ...getTableColumns(tasks), goal: goals.key })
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
    if (record == null) return Task.delete().where(eq(tasks.id, id)).run();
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
    Task.insert().values({ id, ...row })
      .onConflictDoUpdate({ target: tasks.id, set: row }).run();

    if (children.length && children !== before?.subtasks)
      this.saveOrder(TaskSubtask, id, children.map(child_id => ({ child_id })));
    if (orderedSteps.length && orderedSteps !== before?.steps)
      this.saveOrder(TaskStep, id, orderedSteps.map(({ id, name, sticker }) =>
        ({ id, name, sticker: sticker ?? null })));

    return true;
  }

  saveRecords(patch, expected = null) {
    const editsLinks = Object.values(patch).some(change => change === null || change.subtasks);
    const ids = new Set([...Object.keys(patch), ...Object.keys(expected ?? {})]);
    const before = editsLinks ? this.allRecords()
      : Object.fromEntries([...ids].map(id => [id, this.record(Number(id))]));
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

    for (const key of Object.keys(patch)) this.setRecord(Number(key), all[key], before[key]);
    return true;
  }

  static moveAreas(moves) {
    if (!moves.size) return 0;
    const cases = [...moves].map(([from, to]) => sql`when ${from} then ${to}`);
    const children = TaskSubtask.select({ id: subtasks.child_id })
      .where(eq(subtasks.task_id, tasks.id));

    Task.updateTable()
      .set({ area: sql`case ${tasks.area} ${sql.join(cases, sql` `)} end` })
      .where(and(inArray(tasks.area, [...moves.keys()]), notExists(children))).run();
    return Task.changedRows();
  }

  static reorderTasks(siblings, t, to, after) {
    const target = siblings.indexOf(to);

    if (target < 0) return;
    siblings.splice(target + (after ? 1 : 0), 0, t);
    const order = siblings.map((item, position) => [item.taskId, { position }]);

    return saveRecords(Object.fromEntries(order));
  }
}

export const { moveAreas, reorderTasks } = TaskOperations;

export const saveRecords = patch => TaskOperations.transaction(action => action.saveRecords(patch));
