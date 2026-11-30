// The projects.json collection and current project / stage snapshots.
import { PROJECTS } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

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

  hasTask = async id => {
    const json = await readJson(this.path, {});

    if (json === null) throw new TypeError(`Expected projects in ${this.path}`);
    return this.projectsFrom(json).inProject.has(id);
  };
}

export const projects = new ProjectRepository(PROJECTS);

export const { get: readProject, readStage, hasTask: isProjectTask } = projects;
