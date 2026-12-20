// Read task definitions and change their calendar dates and composition in one transaction.
import { t as tr } from "#/shared/i18n/index.js";
import { TaskContract } from "../contract/task.js";
import { Sticker } from "../model/sticker.js";
import { TaskStep } from "../model/taskStep.js";
import { TaskSubtask } from "../model/taskSubtask.js";
import { alias } from "drizzle-orm/sqlite-core";
import { and, gt, isNull, eq, getTableColumns, inArray, ne, notExists, or, sql } from "drizzle-orm";
import {
  isForeignKeyError, project_stage_tasks as memberships, task_occurrences as occurrences,
  goals, stickers, tasks, task_steps as steps, task_subtasks as subtasks,
} from "#/shared/db/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { FoodTask } from "../model/foodTask.js";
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
  "name", "area", "difficulty", "daytime",
  "position", "current_variant", "recurrence_rule",
];

export class TaskOperations extends RecordOperations {
  static read(select) { return Task.read(() => select(new TaskOperations())); }
  static transaction(change, scope = "tasks") {
    const operations = new TaskOperations();

    // A deferred child reference may fail only when SQLite commits the entire edit.
    return Task.transaction(() => change(operations), scope).catch(operations.writeError);
  }

  changes = new TaskUndo(this);

  writeError = error => {
    const { message } = error.cause ?? error;

    if (message === "subtasks cannot contain subtasks")
      return this.say(tr("planning.tasks.noNestedSubtasks"));
    if (isForeignKeyError(error) || message === "CHECK constraint failed: task_id <> child_id"
      || message === "circular occurrence parent")
      return this.say(tr("planning.tasks.invalidSubtasks"));
    throw error;
  };

  static schedule(target, date, done = false, today = undefined) {
    const item = target.isPool ? target : target.plan ?? target;

    if (done && item.isRecurring && item.isOpen)
      return this.complete(item, { day: date, today: today ?? todayYmd() });

    return this.transaction(action => action.change(item, row => {
      if (done) return [{ date: row.date, completed_on: date, skipped_on: null }];
      return this.move(row, [{ date, completed_on: null, skipped_on: null }], today);
    }));
  }

  // Only a single open plan moving to a different date can leave a skip behind.
  static move(row, dates, today = undefined) {
    const [next] = dates;

    if (dates.length !== 1 || !row.date || !TaskOccurrence.isOpen(row)) return dates;
    if (!next.date || !TaskOccurrence.isOpen(next) || next.date === row.date) return dates;
    const day = today ?? todayYmd();

    return row.date > day ? dates : [next, { date: row.date, skipped_on: day }];
  }

  static unschedule(item, today = todayYmd()) {
    if (!TaskContract.canUnschedule(item)) return false;
    return this.transaction(action => action.change(item, row =>
      row.date > today ? [] : [{ date: row.date, skipped_on: today }]));
  }

  static pauseOrResume(target, today) {
    if (!target.isPaused) return this.unschedule(target.plan ?? target, today);
    return this.transaction(action => action.change(target, () =>
      [{ date: target.firstDay(today) ?? today }]));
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
    const hasPlan = !occurrence && !record?.pool && !!this.openPlans(id).get();
    const check = TaskContract.calendarChange({ task, occurrence, row, record, expected, hasPlan });

    if (!check.valid) return this.say(check.problem);
    const open = TaskOccurrence.isOpen(row);

    try {
      const result = TaskContract.calendarResult(record, row,
        apply(row, row.parent == null ? task.rule : null));

      if (!result.valid) return this.say(result.problem);
      const output = result.value;
      const updated = new Task({ ...record, ...patch }, id);
      const copies = open && updated.variants.length && updated.isRecurring
        ? TaskOccurrence.copies(id).filter(r => r.id !== row.id && r.parent == null) : [];
      const next = open ? updated.nextVariantAfter(output, copies) : null;
      const records = this.familyRecords(id, updated.record, family);

      const { groups, completed } = occurrence
        ? changeSubtasks(family, index, output, records, {
          unlinkChildren: patch.composition_mode && record.subtasks?.length
            && !updated.record.subtasks?.length,
          sync: "subtasks" in patch && !RecordOperations.matches(patch.subtasks, record.subtasks),
          skip,
        })
        : { groups: output.map(dates => TaskGroup.fromRecord(dates, id, records)), completed: [] };

      const saved = this.replace(family, groups);

      const finishedChild = row.parent != null && open && output.some(r => r.completed_on);
      const variant = next ?? (finishedChild ? updated.nextVariant : null);

      for (const key of new Set(completed)) {
        const child = new Task(records[key], key);

        if (child.variants.length) this.rotate(key, child.nextVariant, child.record);
      }

      if (Object.keys(patch).length) {
        if (variant !== null) patch.current_variant = variant;
        if (!this.saveRecords({ [id]: patch })) return false;
      } else if (variant !== null) this.rotate(id, variant, record);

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

  rotate(id, variant, record) {
    if (variant === record.current_variant) return;
    this.changes.remember(id, record);
    Task.update(id, { current_variant: variant });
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

  allRecords(ids = undefined) {
    return Object.fromEntries(TaskOperations.#rows(ids).map(({ id, ...fields }) =>
      [id, fields]));
  }

  // A repeat needs all its parent's children, even those missing from this calendar date.
  familyRecords(id, record, family = []) {
    const ids = new Set(family.map(row => row.task_id));

    ids.delete(id);
    if (ids.size) {
      const children = TaskSubtask.select({ id: subtasks.child_id })
        .where(inArray(subtasks.task_id, [...ids])).all();

      for (const child of children) ids.add(child.id);
    }

    for (const child of record.subtasks ?? []) ids.add(child);
    ids.delete(id);
    const records = ids.size ? this.allRecords([...ids]) : {};

    records[id] = record;
    return records;
  }

  activeNames() {
    return Task.select({ id: tasks.id, name: tasks.name })
      .where(eq(tasks.is_archived, false)).orderBy(tasks.id).all();
  }

  addRecord(record) {
    const { id } = Task.insert().values({ name: record.name })
      .returning({ id: tasks.id }).get();
    this.changes.records.set(id, undefined);
    if (Object.keys(record).length > 1) this.setRecord(id, record);
    return id;
  }

  setRecord(id, record, before = this.record(id)) {
    this.changes.remember(id, before);
    TaskOperations.saveRecord(id, record, before);
  }

  insert(row, parent, position, original = null) {
    const { task_id, date, completed_on = null, skipped_on = null,
      daytime = null, day_position = null } = row;
    const fields = { task_id, parent, position, date, completed_on, skipped_on,
      daytime, day_position };

    if (!TaskOccurrence.needsOccurrence(fields)) return null;

    if (original) {
      TaskOccurrence.updateChanged(original.id, fields, original);
      return original.id;
    }

    const { id } = TaskOccurrence.insert().values(fields).returning({ id: occurrences.id }).get();

    this.changes.rows.set(id, undefined);
    return id;
  }

  openPlans(id, exceptParent = null) {
    const plans = TaskOccurrence.select({ id: occurrences.id });
    const open = and(eq(occurrences.task_id, id), isNull(occurrences.completed_on),
      isNull(occurrences.skipped_on));

    if (exceptParent == null) return plans.where(open);
    const parent = alias(occurrences, "parent_plan");

    return plans.leftJoin(parent, eq(parent.id, occurrences.parent))
      .where(and(open, or(isNull(parent.id), ne(parent.task_id, exceptParent))));
  }

  canArchive(id, exceptParent = null) {
    const project = ProjectStageTask.select({ id: memberships.id })
      .where(eq(memberships.task_id, id));
    const food = FoodTask.select({ id: FoodTask.table.id }).where(eq(FoodTask.table.task_id, id));
    const owners = TaskSubtask.select({ id: subtasks.id })
      .innerJoin(tasks, eq(tasks.id, subtasks.task_id))
      .where(and(eq(subtasks.child_id, id), eq(tasks.is_archived, false),
        exceptParent == null ? undefined : ne(subtasks.task_id, exceptParent)));

    return !!Task.select({ id: tasks.id }).where(and(
      eq(tasks.id, id), eq(tasks.is_archived, false), eq(tasks.is_pool, false),
      or(isNull(tasks.recurrence_rule), eq(tasks.recurrence_rule, "")),
      notExists(project), notExists(food), notExists(owners),
      notExists(this.openPlans(id, exceptParent)),
    )).get();
  }

  archiveIfUnused(id, withChildren = false) {
    if (!this.canArchive(id)) return;
    const record = this.record(id);

    this.changes.remember(id, record);
    Task.update(id, { is_archived: true });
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
        chosen.set(row, original);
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
      foodIds: new Set(FoodTask.all().map(row => row.task_id)),
    }));
  }

  static index() {
    return Task.read(() => TaskOperations.#rows());
  }

  static show(id) {
    return Task.read(() => TaskOperations.#rows([id])[0]);
  }

  static #rows(ids = undefined) {
    const byTask = column => ids === undefined ? undefined : inArray(column, ids);
    const results = new Map();

    const rows = Task.select({ ...getTableColumns(tasks), goal: goals.key, sticker: stickers })
      .leftJoin(stickers, eq(stickers.id, tasks.sticker_id))
      .leftJoin(goals, eq(goals.task_id, tasks.id)).where(byTask(tasks.id)).orderBy(tasks.id).all();

    for (const row of rows) {
      const record = { id: row.id };

      for (const field of fields) {
        const value = row[field];

        if (value !== null) record[field] = value;
      }

      if (row.sticker) record.sticker = row.sticker;
      if (row.goal !== null) record.goal = row.goal;
      if (row.is_pool) record.pool = true;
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
      const ordered = TaskStep.select({
        id: steps.id, task_id: steps.task_id, name: steps.name, sticker: stickers,
      }).leftJoin(stickers, eq(stickers.id, steps.sticker_id)).where(byTask(steps.task_id))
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
    const rows = entries.map(fields => ({ fields, before: existing.get(fields[key]) }));
    const order = TaskContract.compositionOrder(rows);

    if (!order.valid) throw new Error(order.problem);
    const retained = order.value;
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

      model.updateChanged(before.id, { ...fields, position }, before);
    }
  }

  static #columns(record) {
    const row = {};

    for (const field of fields) row[field] = record[field] ?? null;
    row.sticker_id = Sticker.idFor(record.sticker);
    row.is_pool = record.pool ?? false;

    row.composition_mode = record.composition_mode ?? "subtasks";
    row.variants = record.variants ?? [];
    row.is_archived = !!record.archived;

    return row;
  }

  static saveRecord(id, record, before) {
    if (record == null) return Task.delete().where(eq(tasks.id, id)).run();
    const row = this.#columns(record);
    const children = record.subtasks ?? [], orderedSteps = record.steps ?? [];

    if (before?.subtasks?.length && !children.length)
      TaskSubtask.delete().where(eq(subtasks.task_id, id)).run();
    if (before?.steps?.length && !orderedSteps.length)
      TaskStep.delete().where(eq(steps.task_id, id)).run();

    if (before) Task.updateChanged(id, row, this.#columns(before));
    else Task.insert().values({ id, ...row }).run();

    if (children.length && !RecordOperations.matches(children, before?.subtasks))
      this.saveOrder(TaskSubtask, id, children.map(child_id => ({ child_id })));
    if (orderedSteps.length && !RecordOperations.matches(orderedSteps, before?.steps))
      this.saveOrder(TaskStep, id, orderedSteps.map(({ id, name, sticker }) =>
        ({ id, name, sticker_id: Sticker.idFor(sticker) })));

    return true;
  }

  saveRecords(patch, expected = null) {
    const ids = new Set([...Object.keys(patch), ...Object.keys(expected ?? {})].map(Number));

    for (const [key, fields] of Object.entries(patch)) {
      const related = fields === null ? this.referencedBy(Number(key)) : fields.subtasks ?? [];

      for (const id of related) ids.add(id);
    }

    const before = this.allRecords([...ids]);
    const result = TaskContract.records({ before, patch, expected });

    return this.apply(result, records => {
      for (const key of Object.keys(patch)) this.setRecord(Number(key), records[key], before[key]);
      return true;
    }, null);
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

  // Reorder occurrences in the destination group. The family order and other dates stay intact.
  static reorderTasks(siblings, t, to, after, daytime = to?.dayGroup ?? t.dayGroup) {
    const target = to ? siblings.findIndex(item => item.id === to.id) : siblings.length;

    if (target < 0 || (!to && t.dayGroup === daytime)) return false;
    const order = [...siblings];

    order.splice(target + (to && after ? 1 : 0), 0, t);

    return TaskOperations.transaction(action => {
      const rows = TaskOccurrence.select({ row: occurrences, daytime: tasks.daytime })
        .innerJoin(tasks, eq(tasks.id, occurrences.task_id))
        .where(inArray(occurrences.id, order.map(item => item.id))).all();

      if (!TaskContract.canReorder(order, rows, t, daytime))
        return action.say(tr("planning.tasks.recordChanged"));

      for (const [day_position, item] of order.entries()) {
        const fields = { day_position };

        if (item === t && t.dayGroup !== daytime) fields.daytime = daytime;
        TaskOccurrence.updateChanged(item.id, fields, item.record);
      }

      return true;
    });
  }
}

export const { moveAreas, reorderTasks } = TaskOperations;
