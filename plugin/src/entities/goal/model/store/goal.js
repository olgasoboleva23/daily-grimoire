// All goals for the dashboard and its reminders.
import { shallowRef } from "vue";
import { Goal } from "../goal.js";
import { goals } from "../repository/goals.js";

export const goalStore = {
  goals: shallowRef([]),
  putGoals(json) {
    const entries = Object.entries(json).map(([key, record]) => new Goal(record, key));

    goals.load(json);
    this.goals.value = entries;
  },
};
