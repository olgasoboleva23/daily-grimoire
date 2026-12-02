// Serialize task line changes, their matching record patches and guarded undo.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { MASTER } from "#/shared/config/index.js";
import { say } from "#/shared/ui/notice.js";
import { editLine, serial, undoLines } from "#/shared/vault/index.js";
import { Task } from "../model/task.js";
import { VariantProblem } from "../model/variant.js";
import { recordsFromDisk } from "../model/repository/tasks.js";
import { previousTaskFields, saveRecords } from "./task.js";

// One write at a time, including its queue change and undo; dialogs do not hold the queue.
export const writeTask = serial();

export const editTaskLine = (t, fn, options = {}) =>
  writeTask(() => changeTaskLine(t, fn, {}, options));

// Keep Tasks' output intact. If the JSON save fails, restore only our unchanged log edit.
// A modal supplies the original line and record so a concurrent edit wins over the old form.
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
  let before, after, around, lastCopy = false, archivedOpen = false;

  try {
    if (!await editLine(src.path, src.line,
      line => expected ? line === expected.line : new Task(line).sameAs(t),
      (line, lines) => {
        before = line;
        after = fn(line, lines);
        archivedOpen = record?.archived && (t.isOpen ||
          after?.split("\n").some(copy => new Task(copy).isOpen));
        if (archivedOpen) return line;
        if (isProjectTask && after === null && src.path === MASTER && record &&
          !record.pool && !record.archived) {
          lastCopy = !Task.itemsFrom(MASTER, lines.join("\n")).some(item =>
            item.line !== src.line && Task.of(item).id === id);
        }

        around = { above: lines[src.line - 1], below: lines[src.line + 1] };
        const next = new Task(line, null, updated).nextVariantAfter(after,
          lines.filter((_, i) => i !== src.line));

        if (next !== null) patch = { ...patch, currVariant: next };
        Object.assign(updated, patch);
        return after;
      })) return null;
    if (archivedOpen) {
      say("Restore the archived task first");
      return null;
    }
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    say(error.message);
    return null;
  }

  const added = after === null ? [] : after.split("\n");
  const revert = () => undoLines(src.path, src.line, added, before, around)();

  let removedRecord = false;

  try {
    removedRecord = lastCopy && !await isProjectTask(id);
    if ((removedRecord || Object.keys(patch).length) &&
      !await saveRecords({ [id]: removedRecord ? null : patch }, { [id]: record })) {
      await revert();
      return null;
    }
  } catch (error) {
    await revert();
    throw error;
  }

  let undone = false;

  return () => writeTask(async () => {
    if (undone) return false;
    const restoreRecord = removedRecord || Object.keys(patch).length > 0;
    const expectedRecord = removedRecord ? undefined : updated;

    if (restoreRecord || new Task(before).isOpen) {
      const all = await recordsFromDisk();

      if (!all) return false;
      if ((new Task(before).isOpen && all[id]?.archived) ||
        (restoreRecord && !RecordOperations.matches(all[id], expectedRecord))) {
        say("task changed — undo not applied");
        return false;
      }
    }

    if (!await revert()) return false;
    try {
      const restore = removedRecord ? record : previousTaskFields(record, patch);

      if (restoreRecord && !await saveRecords({ [id]: restore }, { [id]: expectedRecord })) {
        await undoLines(src.path, src.line, [before], after, around)();
        return false;
      }
    } catch (error) {
      await undoLines(src.path, src.line, [before], after, around)();
      throw error;
    }

    undone = true;
    return true;
  });
}
