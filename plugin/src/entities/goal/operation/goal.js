// Add, edit and remove goals while keeping their external keys stable.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import * as contract from "../contract/goal.js";
import { goals } from "../model/repository/goals.js";

class GoalOperations extends RecordOperations {
  changedRecordMessage = "the goal changed meanwhile: open its window again";
  missingRecordMessage = "that goal is gone";

  addGoal = values => this.repository.edit(all => this.apply(contract.goal(values, all),
    value => ({ ...all, [value.key]: contract.goalRecord(value) }), null));

  saveGoal = (id, values, before) => this.change(id,
    () => contract.goal({ ...values, key: id }),
    (record, value) => {
      const { perWeek, ...rest } = record;

      return { ...rest, ...contract.goalRecord(value) };
    }, { before });

  deleteGoal = (id, before) => this.remove(id, ok, { before });
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(goals);
