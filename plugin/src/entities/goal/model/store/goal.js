// The goal records shared by the dashboard and its other readers.
import { Store } from "#/shared/lib/store.js";
import { Goal } from "../goal.js";

class GoalStore extends Store {
  constructor() {
    super({ state: { goals: null } });
  }

  watch() {
    Goal.watch(rows => { this.state.goals = rows; }, () => { this.state.goals = null; });
  }
}

const goalStore = new GoalStore();
goalStore.watch();

export const useGoalStore = () => goalStore.state;
