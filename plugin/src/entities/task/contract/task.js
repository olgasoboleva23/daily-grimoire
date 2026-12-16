// Validate task edits against the current definition, plan and related tasks.
import isEqual from "lodash/isEqual.js";
import { isDate, todayYmd } from "#/shared/lib/dates.js";
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./task.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";

export const difficultyOf = record =>
  record?.subtasks?.length ? "none" : record?.difficulty ?? null;

export const areaOf = record => record?.subtasks?.length ? null : record?.area ?? null;

export const hasRequiredFields = record => !!(record.subtasks?.length
  || (record.difficulty && record.area));

export const variantNames = text => text.split("\n").map(s => s.trim()).filter(Boolean);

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

export function task(input, record) {
  const result = check(schema.task, input);

  if (!result.valid) return result;
  const updated = { ...record, ...result.value };

  result.value.difficulty = difficultyOf(updated);
  result.value.area = areaOf(updated);
  if (!("variants" in input)) return result;
  const queue = variants(input.variants, input.current_variant);

  return queue.valid ? ok({ ...result.value, ...queue.value }) : queue;
}

export const currentVariant = record =>
  record?.variants?.length ? record.current_variant ?? record.variants[0] : null;

export const isOpen = row => !row.completed_on && !row.skipped_on;

export const canUnschedule = item => !!(item?.isOpen && item.id);

// Undated inbox cards do not need a calendar row. Their completions do.
export const needsOccurrence = row => !!(row.date || row.completed_on);

// Reordering alone does not invalidate an open editor or an undo.
export function sameOccurrence(a, b) {
  if (!a || !b) return a === b;
  return a.id === b.id && a.task_id === b.task_id && a.parent === b.parent && a.date === b.date
    && a.completed_on === b.completed_on && a.skipped_on === b.skipped_on;
}

// Only a single open plan moving to a different date can leave a skip behind.
export function move(row, dates, today = undefined) {
  const [next] = dates;

  if (dates.length !== 1 || !row.date || !isOpen(row)) return dates;
  if (!next.date || !isOpen(next) || next.date === row.date) return dates;
  const day = today ?? todayYmd();

  return row.date > day ? dates : [next, { date: row.date, skipped_on: day }];
}

// An editor checks the whole original record. A calendar click depends only on the
// selected occurrence, its variant and (for a root) the repeat rule.
export function calendarChange({ task, occurrence, row, record, expected, hasPlan }) {
  const changed = () => fail(tr("planning.tasks.recordChanged"));

  if (!record || !row || row.task_id !== task.id) return changed();
  if (expected && !isEqual(record, expected.record)) return changed();
  if (occurrence) {
    if (!sameOccurrence(row, occurrence.record)) return changed();
    if (row.parent == null && task.rule !== (record.recurrence_rule ?? null)) return changed();
    if (task.currentVariant !== currentVariant(record)) return changed();
  } else if (!isEqual(record, task.record) || (!record.pool && hasPlan)) return changed();

  return ok(row);
}

export function archive(record, expected, { archived, date = null }) {
  if (!record || !!record.archived !== archived || !isEqual(record, expected))
    return fail(tr("planning.tasks.taskChanged"));
  if (date !== null && !isDate(date)) return fail(tr("planning.tasks.chooseDay"));
  return ok(record);
}

export function contains(id, target, recordFor, visited = new Set()) {
  if (id === target) return true;
  if (visited.has(id)) return false;
  visited.add(id);
  return (recordFor(id)?.subtasks ?? [])
    .some(child => contains(child, target, recordFor, visited));
}

// Validate the final composition across the entire edit, including newly added children.
export function records(before, patch, expected) {
  for (const [id, original] of Object.entries(expected ?? {}))
    if (!isEqual(before[id], original)) return fail(tr("planning.tasks.recordChanged"));

  const all = { ...before };

  for (const [id, fields] of Object.entries(patch)) {
    if (fields === null) delete all[id];
    else all[id] = { ...all[id], ...fields };
  }

  for (const [key, fields] of Object.entries(patch)) {
    if (fields && !fields.subtasks) continue;
    const id = Number(key);
    const children = fields?.subtasks ?? [];
    const added = children.filter(child => !before[id]?.subtasks?.includes(child));
    const hasParent = Object.values(all).some(record => record.subtasks?.includes(id));

    if (added.length && (hasParent || added.some(child => all[child]?.subtasks?.length)))
      return fail(tr("planning.tasks.noNestedSubtasks"));
    if ((!fields && hasParent) || added.some(child => all[child]?.archived) ||
      children.some(child => !all[child] || contains(child, id, key => all[key])))
      return fail(tr("planning.tasks.invalidSubtasks"));
  }

  return ok(all);
}

export function calendarResult(record, row, output) {
  if (record.archived && (isOpen(row) || output.some(isOpen)))
    return fail(tr("planning.tasks.restoreFirst"));
  return ok(output);
}

export function nextVariant(record) {
  const names = record.variants;

  if (!names?.length) return ok(null);
  const index = names.indexOf(currentVariant(record));

  if (index < 0) return fail(tr("planning.tasks.chooseVariant"));
  return ok(names[(index + 1) % names.length]);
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
  if (!sameOccurrence(current, after)) return false;
  if (before && isOpen(before) && archived) return false;
  return children.every(child => snapshot.rows.has(child.id));
}
