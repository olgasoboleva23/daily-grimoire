// The Projects and Calendar pages share the saved projects and stage memberships.
import { Store } from "#/shared/lib/store.js";
import { projects } from "../repository/projects.js";

class ProjectStore extends Store {
  constructor(repository) {
    super({ state: { projects: null, inProject: new Set() } });
    repository.watch(records => {
      this.state.projects = records && new Map(Object.entries(records));
      this.state.inProject = new Set(Object.values(records ?? {})
        .flatMap(project => project.stages.flatMap(stage => stage.tasks)));
    });
  }
}

export const projectStore = new ProjectStore(projects).state;
