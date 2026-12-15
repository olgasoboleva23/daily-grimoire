// One project stage and the task lines shown for it on Projects and Calendar.
import { and, eq } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { project_stages as stages } from "#/shared/db/tables.js";

export class Stage extends RecordModel {
  static table = stages;
  static scope = "projects";

  static matches(project, expected) {
    return and(eq(stages.id, expected.id), eq(stages.project_id, project),
      eq(stages.name, expected.name));
  }

  get id() { return this.record.id; }

  entries(lines) {
    return [...new Set(this.record.tasks ?? [])].map(id => lines.get(id)).filter(Boolean);
  }

  static index(tasks, catalog = []) {
    const lines = new Map();

    for (const task of tasks) {
      const id = task.taskId;

      if (!id || task.task.isArchived || !(task.isOpen || task.isDone)) continue;
      if (!lines.has(id) || (task.isOpen && lines.get(id).done)) {
        lines.set(id, { id, t: task, done: task.isDone });
      }
    }

    for (const task of catalog)
      if (!lines.has(task.id) || task.isPaused)
        lines.set(task.id, { id: task.id, t: task, done: false });
    return lines;
  }
}
