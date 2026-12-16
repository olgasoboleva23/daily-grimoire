// Validate task edits against the current definition, plan and related tasks.
import isEqual from "lodash/isEqual.js";
import { isDate } from "#/shared/lib/dates.js";
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./task.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { Task } from "../model/task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";

export class TaskContract {
  static hasRequiredFields = record => !!(record.subtasks?.length
    || (record.difficulty && record.area));

  static variants(names, current_variant) {
    const queue = check(schema.queue, { variants: names, current_variant });

    if (!queue.valid) return queue;
    // Ajv indexes strings on an object. Prefixing also distinguishes duplicate "__proto__" names.
    const keys = names.map(name => "#" + name.toLowerCase());
    const distinct = check(schema.distinctNames, keys);

    if (!distinct.valid) return distinct;
    if (names.length && !schema.selection(queue.value))
      return fail(tr("planning.tasks.chooseVariant"));
    return queue;
  }

  static variantNames(text) {
    return text.split("\n").map(name => name.trim()).filter(Boolean);
  }

  static create(formValues) {
    const result = this.#fields(formValues);

    return result.valid ? ok({ ...result.value, goal: null }) : result;
  }

  static update(formValues, originalTask) {
    return this.#fields(formValues, originalTask);
  }

  static #fields(formValues, originalTask = undefined) {
    const result = check(schema.task, formValues);

    if (!result.valid) return result;
    const fields = result.value;
    const task = new Task({ ...originalTask, ...fields });

    fields.area = task.area;
    fields.difficulty = task.difficulty;
    if (!("variants" in formValues)) return result;
    const queue = this.variants(formValues.variants, formValues.current_variant);

    return queue.valid ? ok({ ...fields, ...queue.value }) : queue;
  }

  static subtask(formValues, known) {
    const name = formValues.name?.trim();

    if (!name || !this.hasRequiredFields(formValues) || formValues.subtasks?.length)
      return fail(tr("planning.tasks.checkSubtask"));
    const key = Task.nameKey(name);

    if (known.some(task => !task.archived && Task.nameKey(task.name ?? "") === key))
      return fail(tr("planning.tasks.duplicateSubtask", { name }));
    const result = this.#fields(formValues);

    return result.valid ? ok({ ...result.value, name }) : result;
  }

  static canReorder(order, rows, moving, daytime) {
    if (rows.length !== order.length) return false;
    const current = new Map(rows.map(item => [item.row.id, item]));

    return order.every(item => {
      const stored = current.get(item.id);

      if (!stored || !item.isOpen || item.date !== moving.date) return false;
      return (item === moving || item.dayGroup === daytime)
        && TaskOccurrence.matches(stored.row, item.record)
        && stored.row.day_position === item.record.day_position
        && (stored.row.daytime ?? stored.daytime) === item.daytime;
    });
  }

  static canUnschedule = item => !!(item?.isOpen && item.id);

  // An editor checks the whole original record. A calendar click depends only on the
  // selected occurrence, its variant and (for a root) the repeat rule.
  static calendarChange({ task, occurrence, row, record, expected, hasPlan }) {
    const changed = () => fail(tr("planning.tasks.recordChanged"));

    if (!record || !row || row.task_id !== task.id) return changed();
    if (expected && !isEqual(record, expected.record)) return changed();
    if (occurrence) {
      if (!TaskOccurrence.matches(row, occurrence.record)) return changed();
      if (row.parent == null && task.rule !== (record.recurrence_rule ?? null)) return changed();
      if (task.currentVariant !== new Task(record, task.id).currentVariant) return changed();
    } else if (!isEqual(record, task.record) || (!record.pool && hasPlan)) return changed();

    return ok(row);
  }

  static archive(record, expected, { archived, date = null }) {
    if (!record || !!record.archived !== archived || !isEqual(record, expected))
      return fail(tr("planning.tasks.taskChanged"));
    if (date !== null && !isDate(date)) return fail(tr("planning.tasks.chooseDay"));
    return ok(record);
  }

  // A retained archived child belongs to the history. It cannot be newly attached.
  static records({ before, patch, expected }) {
    for (const [id, original] of Object.entries(expected ?? {}))
      if (!isEqual(before[id], original)) return fail(tr("planning.tasks.recordChanged"));

    const records = { ...before };

    for (const [id, fields] of Object.entries(patch))
      records[id] = fields === null ? null : { ...before[id], ...fields };

    for (const [id, fields] of Object.entries(patch)) {
      if (fields === null) {
        if (Object.values(records).some(record => record?.subtasks?.includes(Number(id))))
          return fail(tr("planning.tasks.invalidSubtasks"));
        continue;
      }

      const added = fields.subtasks?.filter(child => !before[id]?.subtasks?.includes(child));

      if (added?.some(child => records[child]?.archived))
        return fail(tr("planning.tasks.invalidSubtasks"));
    }

    return ok(records);
  }

  static calendarResult(record, row, output) {
    if (record.archived && (TaskOccurrence.isOpen(row) || output.some(TaskOccurrence.isOpen)))
      return fail(tr("planning.tasks.restoreFirst"));
    return ok(output);
  }

  static compositionOrder(rows) {
    const retained = new Set();

    for (const { before } of rows) {
      if (!before) continue;
      if (retained.has(before.id)) return fail(tr("planning.tasks.duplicateComposition"));
      retained.add(before.id);
    }

    return ok(retained);
  }

  // Undo may remove a newly created task only if the same action owns all its links and dates.
  static canUndoTask(snapshot, current, after, links) {
    if (!isEqual(current, after)) return false;
    if (!links) return true;
    if (links.inProject || links.copies.some(row => !snapshot.rows.has(row.id))) return false;
    return links.owners.every(owner => snapshot.records.has(owner)
      && !snapshot.records.get(owner)?.subtasks?.includes(links.taskId));
  }

  static canUndoOccurrence(snapshot, before, after, current, children, archived) {
    if (!TaskOccurrence.matches(current, after)) return false;
    // Undo of a move or a new repeat must not discard the order set later on its new date.
    if (after && before?.date !== after.date && after.day_position !== current.day_position)
      return false;
    if (before && TaskOccurrence.isOpen(before) && archived) return false;
    return children.every(child => snapshot.rows.has(child.id));
  }
}
