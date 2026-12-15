// The task record, its rules and the operations available to the calendar and other slices.
export * as taskContract from "./contract/task.js";

export { TasksPluginLine } from "./model/tasksPluginLine.js";

export { withSubtasks } from "./model/taskGroup.js";

export { SubtaskDrafts } from "./model/subtaskDrafts.js";

export { Task } from "./model/task.js";

export { VariantProblem } from "./model/variant.js";

export { useTaskStore } from "./model/store/task.js";

export { TaskOccurrence } from "./model/taskOccurrence.js";

export { TaskOperations } from "./operation/task.js";

export { editTaskLine, changeTaskLine } from "./operation/changeTaskLine.js";

export { archiveChoices, archiveTask, restoreTask, deleteArchived } from "./operation/archive.js";

export { placeTask, setDue, taskFromPool,
  toggleTaskLine } from "./operation/master.js";

export { moveAreas, reorderTasks, saveRecords } from "./operation/task.js";

export { taskChoices } from "./ui/taskChoices.js";

export { default as TaskText } from "./ui/TaskText.vue";

export { default as TaskWindow } from "./ui/TaskWindow/index.vue";

export { pickTask, pickExistingTask, taskName } from "./ui/pickTask.js";

export { openTaskWindow } from "./ui/TaskWindow/open.js";

export { cancelPendingTaskActions, deferTaskAction, pendingTasks } from "./ui/pending.js";

export { default as PendingTask } from "./ui/PendingTask.vue";
