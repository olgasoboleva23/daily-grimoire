// The Projects and Calendar pages share the saved projects and stage memberships.
import { Store } from "#/shared/lib/store.js";
import { Project } from "../project.js";

class ProjectStore extends Store {
  constructor() {
    super({ state: { projects: null, inProject: new Set() } });
    Project.watch(rows => {
      this.state.projects = rows && new Map(rows.map(row => [row.id, row]));
      this.state.inProject = new Set((rows ?? [])
        .flatMap(project => project.stages.flatMap(stage => stage.tasks)));
    });
  }
}

export const projectStore = new ProjectStore().state;
