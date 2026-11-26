// Dashboard goals widget: its view and the changes that reload it.
import { goalStore } from "#/entities/goal/index.js";
import { taskStore } from "#/entities/task/index.js";
import GoalsWidget from "./ui/index.vue";
import { loadGoals } from "./model/store.js";

export const goalsWidget = {
  view: GoalsWidget, load: loadGoals, stores: [goalStore.goals, taskStore.version],
};
