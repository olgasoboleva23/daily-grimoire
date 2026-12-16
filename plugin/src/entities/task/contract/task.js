// Validate task edits against the current definition, plan and related tasks.
import isEqual from "lodash/isEqual.js";
import { isDate } from "#/shared/lib/dates.js";
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./task.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { Task } from "../model/task.js";
import { TaskOccurrence } from "../model/taskOccurrence.js";

export const hasRequiredFields = record => !!(record.subtasks?.length
  || (record.difficulty && record.area));

export function variants(names, current_variant) {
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

export function task(input) {
  const result = check(schema.task, input);

  if (!result.valid) return result;
  if (!("variants" in input)) return result;
  const queue = variants(input.variants, input.current_variant);

  return queue.valid ? ok({ ...result.value, ...queue.value }) : queue;
}

export const canUnschedule = item => !!(item?.isOpen && item.id);

// An editor checks the whole original record. A calendar click depends only on the
// selected occurrence, its variant and (for a root) the repeat rule.
export function calendarChange({ task, occurrence, row, record, expected, hasPlan }) {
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

export function archive(record, expected, { archived, date = null }) {
  if (!record || !!record.archived !== archived || !isEqual(record, expected))
    return fail(tr("planning.tasks.taskChanged"));
  if (date !== null && !isDate(date)) return fail(tr("planning.tasks.chooseDay"));
  return ok(record);
}

// Validate the final composition across the entire edit, including newly added children.
export function records({ before, patch, expected, all }) {
  for (const [id, original] of Object.entries(expected ?? {}))
    if (!isEqual(before[id], original)) return fail(tr("planning.tasks.recordChanged"));

  for (const [key, fields] of Object.entries(patch)) {
    if (fields && !fields.subtasks) continue;
    const id = Number(key);
    const children = fields?.subtasks ?? [];
    const added = children.filter(child => !before[id]?.subtasks?.includes(child));
    const hasParent = Object.values(all).some(record => record.subtasks?.includes(id));

    if (added.length && (hasParent || added.some(child => all[child]?.subtasks?.length)))
      return fail(tr("planning.tasks.noNestedSubtasks"));
    if ((!fields && hasParent) || added.some(child => all[child]?.archived) ||
      children.some(child => !all[child] || Task.contains(child, id, key => all[key])))
      return fail(tr("planning.tasks.invalidSubtasks"));
  }

  return ok(all);
}

export function calendarResult(record, row, output) {
  if (record.archived && (TaskOccurrence.isOpen(row) || output.some(TaskOccurrence.isOpen)))
    return fail(tr("planning.tasks.restoreFirst"));
  return ok(output);
}

export function compositionOrder(rows) {
  const retained = new Set();

  for (const { before } of rows) {
    if (!before) continue;
    if (retained.has(before.id)) return fail(tr("planning.tasks.duplicateComposition"));
    retained.add(before.id);
  }

  return ok(retained);
}

// Undo may remove a newly created task only if the same action owns all its links and dates.
export function canUndoTask(snapshot, current, after, links) {
  if (!isEqual(current, after)) return false;
  if (!links) return true;
  if (links.inProject || links.copies.some(row => !snapshot.rows.has(row.id))) return false;
  return links.owners.every(owner => snapshot.records.has(owner)
    && !snapshot.records.get(owner)?.subtasks?.includes(links.taskId));
}

export function canUndoOccurrence(snapshot, before, after, current, children, archived) {
  if (!TaskOccurrence.matches(current, after)) return false;
  if (before && TaskOccurrence.isOpen(before) && archived) return false;
  return children.every(child => snapshot.rows.has(child.id));
}
