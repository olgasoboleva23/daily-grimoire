import {
  taskContract, TasksPluginLine, Task, TaskOperations, TaskOccurrence,
} from "#/entities/task/index.js";

export function readTaskEdit(target) {
  const task = target.task ?? target;
  const item = target instanceof TaskOccurrence ? target : task.isPool ? null : task.plan;

  return TaskOperations.read(operations => {
    const record = operations.record(task.id);

    if (!record || record.archived || (target.isPool && !record.pool)) return null;
    const current = new Task(record, task.id);
    const row = item && TaskOccurrence.find(item.id);

    if (item && !taskContract.sameOccurrence(row, item.record)) return null;
    const preset = { ...current.picks, pool: current.isPool };

    if (target.isPool) preset.name = current.name;
    const line = target.isPool ? null : TasksPluginLine.format(current.name, row ?? {},
      row?.parent == null ? current.rule : null);

    return { preset, variants: !item || item.isOpen, record, line };
  });
}
