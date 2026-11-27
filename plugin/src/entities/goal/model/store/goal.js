// The goal records shared by the dashboard and its other readers.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { goals } from "../repository/goals.js";

class GoalStore extends Store {
  constructor(repository) {
    super({ state: { goals: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => { this.state.goals = repository.recordsFrom(json); },
    });
  }
}

const goalStore = new GoalStore(goals);

export const useGoalStore = () => goalStore.state;
