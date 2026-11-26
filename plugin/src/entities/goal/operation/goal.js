// Add, edit and remove goals while keeping their external keys stable.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { fail, ok } from "#/shared/lib/check.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/goal.js";
import { goals } from "../model/repository/goals.js";

const changed = "the goal changed meanwhile: open its window again";
const same = (record, before) => JSON.stringify(record) === JSON.stringify(before);

class GoalOperations extends RecordOperations {
  missingRecordMessage = "that goal is gone";

  addGoal = async values => {
    let problem;
    const saved = await this.repository.edit(all => {
      const result = contract.goal(values, all);

      if (!result.valid) {
        problem = result.problem;
        return null;
      }

      return { ...all, [result.value.key]: contract.goalRecord(result.value) };
    });

    return saved || say(problem);
  };

  saveGoal = (id, values, before) => this.change(id,
    record => same(record, before) ? contract.goal({ ...values, key: id }) : fail(changed),
    (record, value) => {
      const { perWeek, ...rest } = record;

      return { ...rest, ...contract.goalRecord(value) };
    });

  deleteGoal = (id, before) => this.remove(id,
    record => same(record, before) ? ok(record) : fail(changed));
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(goals);
