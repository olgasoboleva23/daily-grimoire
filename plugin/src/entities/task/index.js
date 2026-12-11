// The task record, its rules and the operations available to the calendar and other slices.
export * as taskContract from "./contract/task.js";

export * as taskLine from "./model/taskLine.js";

export { withSubtasks } from "./model/taskGroup.js";

export { SubtaskDrafts } from "./model/subtaskDrafts.js";

export { Task } from "./model/task.js";

export { VariantProblem } from "./model/variant.js";

export { taskStore, startTasks } from "./model/store/task.js";

export { taskDatabase } from "./model/repository/taskDatabase.js";

export { editTaskLine, changeTaskLine, writeTask } from "./operation/changeTaskLine.js";

export { archiveTask, restoreTask } from "./operation/archive.js";

export { removeUndatedLines, placeTask, setDue, taskFromPool,
  toggleTaskLine } from "./operation/master.js";

export { changeGoalLinks, moveAreas, restoreAreas, reorderTasks, saveRecords } from "./operation/task.js";

export { taskChoices } from "./ui/taskChoices.js";

export { default as TaskText } from "./ui/TaskText.vue";

export { default as TaskWindow } from "./ui/TaskWindow/index.vue";

export { pickTask, pickExistingTask, taskName } from "./ui/pickTask.js";

export { openTaskWindow } from "./ui/TaskWindow/open.js";

export { cancelPendingTaskActions, deferTaskAction, pendingTasks } from "./ui/pending.js";

export { default as PendingTask } from "./ui/PendingTask.vue";
