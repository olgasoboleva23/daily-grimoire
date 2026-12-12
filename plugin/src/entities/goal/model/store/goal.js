// The goal records shared by the dashboard and its other readers.
import { Store } from "#/shared/lib/store.js";
import { goals } from "../repository/goals.js";

class GoalStore extends Store {
  constructor(repository) {
    super({ state: { goals: null } });
    repository.watch(records => { this.state.goals = records; });
  }
}

const goalStore = new GoalStore(goals);

export const useGoalStore = () => goalStore.state;
