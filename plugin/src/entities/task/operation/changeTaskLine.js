// Serialize native occurrence changes with their record patches and guarded Undo.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { MASTER } from "#/shared/config/index.js";
import { TasksUnavailable } from "#/shared/host/index.js";
import { say } from "#/shared/ui/notice.js";
import { editChecked, serial, undoLines } from "#/shared/vault/index.js";
import { Task } from "../model/task.js";
import { VariantProblem } from "../model/variant.js";
import { recordsFromDisk } from "../model/repository/tasks.js";
import { previousTaskFields, saveRecords } from "./task.js";
import { changeSubtasks } from "./subtasks.js";

export const writeTask = serial();

export const editTaskLine = (t, fn, options = {}) =>
  writeTask(() => changeTaskLine(t, fn, {}, options));

export async function changeTaskLine(t, fn, patch = {}, options = {}) {
  const { expected, isProjectTask } = options;
  const { id, src } = t;
  const all = await recordsFromDisk();

  if (!all) return null;
  const record = all[id];
  const stale = expected ? !RecordOperations.matches(record, expected.record)
    : new Task("", null, record).currVariant !== t.currVariant;

  if (stale) {
    say("task record changed, try again");
    return null;
  }

  const updated = { ...record, ...patch };
  const patches = {};
  let start, before, added, around, lastCopy = false;
  const rotate = key => {
    const task = new Task("", null, all[key]);

    if (!task.variants.length) return;
    const pos = task.variants.indexOf(task.currVariant);

    if (pos < 0) throw new VariantProblem("Choose the next variant");
    patches[key] = { currVariant: task.variants[(pos + 1) % task.variants.length] };
  };

  try {
    const changed = await editChecked(src.path, lines => {
      let items, index = src.line;

      if (options.locateOccurrence && src.occurrence) {
        items = Task.itemsFrom(src.path, lines.join("\n"));
        const current = items.find(item => item.occurrence === src.occurrence);

        if (!current) return null;
        index = current.line;
      }

      const line = lines[index];

      if (line === undefined || !(expected ? line === expected.line : new Task(line).sameAs(t)))
        return null;

      if (!items && (src.parent != null || /^\s/.test(line)) && "parent" in src) {
        items = Task.itemsFrom(src.path, lines.join("\n"));
        const item = items.find(row => row.line === index);

        if (item?.parent !== src.parent) return null;
      }

      const result = fn(line, lines);

      if (record?.archived && (t.isOpen || result?.split("\n").some(l => new Task(l).isOpen)))
        throw new VariantProblem("Restore the archived task first");
      const next = new Task(line, null, updated).nextVariantAfter(result,
        lines.filter((_, i) => i !== index && !/^\s/.test(lines[i])));

      if (next !== null) patch = { ...patch, currVariant: next };
      else if (src.parent != null && t.isOpen && result && new Task(result).isDone) rotate(id);
      const span = changeSubtasks(lines, index, result, { ...all, [id]: updated }, {
        sync: "subtasks" in patch && !RecordOperations.matches(patch.subtasks, record?.subtasks),
        skip: options.skip,
        path: src.path, items,
      });
      span.completed.forEach(rotate);
      start = span.start;
      before = lines.slice(start, span.end);
      around = { above: lines[start - 1], below: lines[span.end] };
      added = span.lines;
      lines.splice(start, before.length, ...added);
      if (isProjectTask && result === null && src.path === MASTER && record &&
        !record.pool && !record.archived && !Object.values(all).some(r => r.subtasks?.includes(id)))
        lastCopy = !Task.itemsFrom(MASTER, lines.join("\n")).some(item => Task.of(item).id === id);
      return lines;
    });

    if (!changed) return null;
  } catch (error) {
    if (!(error instanceof VariantProblem || error instanceof TasksUnavailable)) throw error;
    say(error.message);
    return null;
  }

  if (Object.keys(patch).length) patches[id] = { ...patches[id], ...patch };
  const revert = () => undoLines(src.path, start, added, before.join("\n"), around)();

  try {
    if (lastCopy && !await isProjectTask(id)) patches[id] = null;
    if (Object.keys(patches).length && !await saveRecords(patches,
      Object.fromEntries(Object.keys(patches).map(k => [k, all[k]])))) {
      await revert();
      return null;
    }
  } catch (error) {
    await revert();
    throw error;
  }

  const saved = {}, restore = {};

  for (const [key, value] of Object.entries(patches)) {
    saved[key] = value === null ? undefined : { ...all[key], ...value };
    restore[key] = value === null ? all[key] : previousTaskFields(all[key], value);
  }

  let undone = false;

  return () => writeTask(async () => {
    if (undone) return false;
    const current = await recordsFromDisk();

    if (!current || before.some(l => new Task(l).isOpen && current[Task.idOf(l)]?.archived)
      || Object.keys(saved).some(k => !RecordOperations.matches(current[k], saved[k]))) {
      say("task changed — undo not applied");
      return false;
    }

    if (!await revert()) return false;
    const reapply = () => undoLines(src.path, start, before,
      added.length ? added.join("\n") : null, around)();

    try {
      if (Object.keys(restore).length && !await saveRecords(restore, saved)) {
        await reapply();
        return false;
      }
    } catch (error) {
      await reapply();
      throw error;
    }

    undone = true;
    return true;
  });
}
