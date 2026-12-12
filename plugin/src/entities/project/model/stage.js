// One project stage and the task lines shown for it on Projects and Calendar.
import { and, eq } from "drizzle-orm";
import { DbModel } from "#/shared/db/dbModel.js";
import { project_stages as stages, project_stage_tasks as members } from "#/shared/db/tables.js";

export class Stage extends DbModel {
  static table = stages;
  static scope = "projects";

  static matches(project, expected) {
    return and(eq(stages.id, expected.id), eq(stages.project_id, project),
      eq(stages.name, expected.name));
  }

  static details(project, expected, transaction) {
    return this.read(orm => {
      const stage = orm.select({ id: stages.id, name: stages.name }).from(stages)
        .where(this.matches(project, expected)).get();

      if (!stage) return null;
      const tasks = orm.select({ task: members.task_id }).from(members)
        .where(eq(members.stage_id, stage.id)).orderBy(members.position).all();

      return { ...stage, tasks: tasks.map(row => row.task) };
    }, transaction);
  }

  static hasTask(id, orm) {
    return !!orm.select({ stage: members.stage_id }).from(members)
      .where(eq(members.task_id, id)).limit(1).get();
  }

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
