// Serialize task line changes, their matching record patches and guarded undo.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { editLine, serial, undoLines } from "#/shared/vault/index.js";
import { Task } from "../model/task.js";
import { VariantProblem } from "../model/variant.js";
import { recordsFromDisk } from "../model/repository/tasks.js";
import { saveRecords } from "./task.js";

// One write at a time, including its queue change and undo; dialogs do not hold the queue.
export const writeTask = serial();

export const editTaskLine = (t, fn) => writeTask(() => changeTaskLine(t, fn));

// Keep Tasks' output intact. If the JSON save fails, restore only our unchanged log edit.
// A modal supplies the original line and record so a concurrent edit wins over the old form.
export async function changeTaskLine(t, fn, patch = {}, expected = null) {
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
  let before, after, around;

  try {
    if (!await editLine(src.path, src.line,
      line => expected ? line === expected.line : new Task(line).sameAs(t),
      (line, lines) => {
        before = line;
        after = fn(line, lines);
        around = { above: lines[src.line - 1], below: lines[src.line + 1] };
        const next = new Task(line, null, updated).nextVariantAfter(after,
          lines.filter((_, i) => i !== src.line));

        if (next !== null) patch = { ...patch, currVariant: next };
        Object.assign(updated, patch);
        return after;
      })) return null;
  } catch (error) {
    if (!(error instanceof VariantProblem)) throw error;
    say(error.message);
    return null;
  }

  const added = after === null ? [] : after.split("\n");
  const revert = () => undoLines(src.path, src.line, added, before, around)();

  try {
    if (Object.keys(patch).length && !await saveRecords({ [id]: patch }, { [id]: record })) {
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
    const queueChanged = "currVariant" in patch;

    if (queueChanged) {
      const all = await recordsFromDisk();

      if (!all) return false;
      if (!RecordOperations.matches(all[id], updated)) {
        say("task changed since completion — undo not applied");
        return false;
      }
    }

    if (!await revert()) return false;
    try {
      if (queueChanged && !await saveRecords({ [id]: { currVariant: record?.currVariant } },
        { [id]: updated })) {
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
