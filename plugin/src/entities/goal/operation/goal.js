// Add, edit and remove goals while keeping their external keys stable.
import { Collection } from "#/shared/db/collection.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import * as contract from "../contract/goal.js";
import { goals } from "../model/repository/goals.js";

class GoalOperations extends RecordOperations {
  changedRecordMessage = "the goal changed meanwhile: open its window again";
  missingRecordMessage = "that goal is gone";

  persist(values, before, linkTasks) {
    return this.apply(contract.goal(values), value =>
      Collection.write(linkTasks ? ["goals", "tasks"] : "goals", reader => {
        const current = this.repository.find(reader.orm, value.key);

        if (before === undefined && current) return this.say("that goal key is taken");
        if (before !== undefined) {
          const check = this.checkRecord(current, ok, { before });

          if (!check.valid) return this.say(check.problem);
        }

        this.repository.save(reader.orm, value.key, contract.goalRecord(value), !current);
        if (linkTasks && !linkTasks(reader)) return false;
        return true;
      }));
  }

  addGoal = (values, linkTasks) => this.persist(values, undefined, linkTasks);
  saveGoal = (id, values, before, linkTasks) =>
    this.persist({ ...values, key: id }, before, linkTasks);

  deleteGoal = (id, before) => this.remove(id, ok, { before });
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(goals);
