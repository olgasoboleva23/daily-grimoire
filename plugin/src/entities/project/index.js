// Public entry for project.
export { projectStore } from "./model/store.js";

export { readProject, readStage } from "./model/repository/projects.js";

export { Project } from "./model/project.js";

export { Stage } from "./model/stage.js";

export {
  createProject, newProject, saveProject, editProject, renameStage, addLink, removeLink,
  addStage, addTaskToStage, removeProjectRecord, removeStageRecord,
  trashProjectCover,
} from "./operation/project.js";

export { openEditProject, openNewProject } from "./ui/ProjectWindow/open.js";
