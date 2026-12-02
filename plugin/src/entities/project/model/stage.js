// One project stage and the task lines shown for it on Projects and Calendar.
import { RecordModel } from "#/shared/lib/recordModel.js";

export class Stage extends RecordModel {
  get id() { return this.record.id; }

  entries(lines) {
    return [...new Set(this.record.tasks ?? [])].map(id => lines.get(id)).filter(Boolean);
  }

  static index(tasks) {
    const lines = new Map();

    for (const task of tasks) {
      const id = task.id;

      if (!id || task.isArchived || !(task.isOpen || task.isDone)) continue;
      if (!lines.has(id) || (task.isOpen && lines.get(id).done)) {
        lines.set(id, { id, t: task, done: task.isDone });
      }
    }

    return lines;
  }
}
