import { Task, TaskEdit } from "#/entities/task/index.js";

export function readTaskEdit(t) {
  return TaskEdit.read(tables => {
    if (!t.id) return null;
    const record = tables.record(t.id);

    if (!record || record.archived || (t.isPool && !record.pool)) return null;
    const task = new Task(t.line, t.src, record);
    const row = t.src.card ? null : tables.row(t.src.dbId);
    const line = row ? Task.nativeLine(row.task_id, row,
      row.parent == null ? record.recurrence_rule : null) : t.line;

    if (!t.src.card && (!row || !new Task(line, { id: row.task_id }).sameAs(task))) return null;
    const preset = { ...task.picks, pool: !!record?.pool };

    if (t.isPool) preset.name = task.name;
    return { preset, variants: t.isPool || task.isOpen, record, line: t.isPool ? null : line };
  });
}
