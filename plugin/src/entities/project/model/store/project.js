// Projects in file order, with the task IDs attached to their stages.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { projects } from "../repository/projects.js";

class ProjectStore extends Store {
  constructor({ repository }) {
    super({ state: { projects: null, inProject: new Set() } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => Object.assign(this.state, repository.projectsFrom(json)),
    });
  }
}

export const projectStore = new ProjectStore({ repository: projects }).state;
