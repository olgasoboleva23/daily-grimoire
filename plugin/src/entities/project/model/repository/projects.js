// The projects.json collection and current project / stage snapshots.
import { PROJECTS } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

class ProjectRepository extends Collection {
  projectsFrom(json) {
    const records = this.recordsFrom(json);
    const projects = records === null ? null : new Map(Object.entries(records));
    const inProject = new Set(Array.from(projects?.values() ?? [])
      .flatMap(project => (project.stages ?? []).flatMap(stage => stage.tasks ?? [])));

    return { projects, inProject };
  }

  readStage = async (key, index, name) => {
    const stage = (await this.get(key))?.stages?.[index];

    return stage && stage.name === name ? stage : null;
  };
}

export const projects = new ProjectRepository(PROJECTS);

export const { get: readProject, readStage } = projects;
