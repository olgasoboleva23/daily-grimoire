import { Task, taskDatabase } from "#/entities/task/index.js";

export function readTaskEdit(t) {
  return taskDatabase.read(tables => {
    if (!t.id) return null;
    const record = tables.record(t.id);

    if (t.isPool && (!record?.pool || record.archived)) return null;
    const task = new Task(t.line, t.src, record ?? t.rec);
    const row = t.isPool ? null : tables.row(t.src.dbId);

    if (row?.is_archived) return null;
    const line = row?.raw ?? null;

    if (!t.isPool && (!line || !new Task(line, { id: row.task_id }).sameAs(task))) return null;
    const preset = { ...task.picks, pool: !!record?.pool };

    if (t.isPool) preset.name = task.name;
    return { preset, variants: t.isPool || task.isOpen, record, line };
  });
}
