// Goals, their weekly targets, operations and window.
export { Goal } from "./model/goal.js";

export { useGoalStore } from "./model/store/goal.js";

export { addGoal, saveGoal, deleteGoal } from "./operation/goal.js";

export { default as GoalWindow } from "./ui/GoalWindow/index.vue";
