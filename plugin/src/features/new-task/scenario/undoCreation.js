// Restore the prior record and remove only the occurrence added with it.
import { isProjectTask } from "#/entities/project/index.js";
import {
  Task, masterText, recordsFromDisk, saveTaskRecord, writeTask, previousTaskFields,
} from "#/entities/task/index.js";
import { MASTER } from "#/shared/config/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { edit } from "#/shared/vault/index.js";

const changed = () => say("Task changed — undo not applied");

export function undoCreation(id, before, patch, line, previousLines) {
  const saved = { ...before, ...patch };
  let used = false;

  return () => writeTask(async () => {
    if (used) return false;
    const all = await recordsFromDisk();

    if (!all || !RecordOperations.matches(all[id], saved)) return changed();
    if (!before && (await isProjectTask(id) ||
      Object.values(all).some(row => row.subtasks?.includes(id)))) return changed();

    // A repeated name can reuse an ID. Compare just its occurrences, preserving neighbouring tasks.
    const added = line ? line.split("\n") : [];
    const expected = [...added.filter(l => Task.idOf(l) === id), ...previousLines];
    const matches = text => {
      const lines = text.split("\n");
      const own = Task.itemsFrom(MASTER, text).filter(item => Task.of(item).id === id);

      return RecordOperations.matches(own.map(item => lines[item.line]), expected);
    };

    if (!matches(await masterText())) return changed();
    const back = previousTaskFields(before, patch);

    if (!await saveTaskRecord(id, back, saved)) return false;
    let removed = !line;

    try {
      if (line) await edit(MASTER, text => {
        if (!matches(text)) return text;
        const lines = text.split("\n");
        const pos = lines.findIndex(l => Task.idOf(l) === id);

        if (pos < 0 || lines.slice(pos, pos + added.length).join("\n") !== line) return text;
        lines.splice(pos, added.length);
        removed = true;
        return lines.join("\n");
      });
    } finally {
      if (!removed) await saveTaskRecord(id, saved, before);
    }

    used = removed;
    return removed || changed();
  });
}
