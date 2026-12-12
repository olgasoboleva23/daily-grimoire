// Public entry for project.
export { projectStore } from "./model/store/project.js";



export { Project } from "./model/project.js";

import { Stage } from "./model/stage.js";

export const isProjectTask = Stage.hasTask;

export { Stage } from "./model/stage.js";

export {
  createProject, newProject, saveProject, editProject, renameStage, addLink, removeLink,
  addStage, addTaskToStage, removeProjectRecord, removeStageRecord,
  trashProjectCover,
} from "./operation/project.js";

export { openEditProject, openNewProject } from "./ui/ProjectWindow/open.js";
