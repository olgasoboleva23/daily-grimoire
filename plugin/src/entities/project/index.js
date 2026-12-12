// Public entry for project.
export { useProjectStore } from "./model/store/project.js";

export { Project } from "./model/project.js";

export { Stage } from "./model/stage.js";

export {
  readProject, readStage, isProjectTask, createProject, newProject, saveProject, editProject,
  renameStage, addLink, removeLink, addStage, addTaskToStage, removeProjectRecord,
  removeStageRecord, trashProjectCover,
} from "./operation/project.js";

export { openEditProject, openNewProject } from "./ui/ProjectWindow/open.js";
