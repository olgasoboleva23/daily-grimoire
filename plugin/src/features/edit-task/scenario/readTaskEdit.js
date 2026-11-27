import { Task, readTaskLine, recordsFromDisk } from "#/entities/task/index.js";

// Keep the raw line and record as they were before either window opens.
export async function readTaskEdit(t) {
  const { id } = t;

  if (!id) return null;
  const all = await recordsFromDisk();

  if (!all) return null;
  const record = all[id];
  const task = new Task(t.line, t.src, record ?? t.rec);
  let line = null;

  if (!t.isPool) {
    line = await readTaskLine(t.src);
    if (!line || !new Task(line).sameAs(task)) return null;
  }

  const preset = { ...task.picks, pool: !!record?.pool };

  if (t.isPool) preset.name = task.name;
  return { preset, variants: t.isPool || task.isOpen, record, line };
}
