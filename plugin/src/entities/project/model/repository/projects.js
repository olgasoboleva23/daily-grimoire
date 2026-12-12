import { eq } from "drizzle-orm";
import { Records } from "#/shared/db/records.js";
import {
  projects as projectTable, project_stage_tasks as memberships,
} from "#/shared/db/tables.js";
import { readProjects, saveProjectRecord } from "./projectRows.js";

class ProjectRepository extends Records {
  read = readProjects;
  save = saveProjectRecord;

  readStage = async (key, index, name) => {
    const stage = (await this.get(key))?.stages?.[index];

    return stage && stage.name === name ? stage : null;
  };

  delete(orm, key) { orm.delete(projectTable).where(eq(projectTable.id, key)).run(); }

  sharesCover(orm, cover) {
    return cover && Boolean(orm.select({ id: projectTable.id }).from(projectTable)
      .where(eq(projectTable.cover, cover)).limit(1).get());
  }
}

export const projects = new ProjectRepository(projectTable, "projects");

export const { get: readProject, readStage } = projects;

export function isProjectTask(id, orm) {
  return Boolean(orm.select({ id: memberships.stage_id }).from(memberships)
    .where(eq(memberships.task_id, id)).limit(1).get());
}
